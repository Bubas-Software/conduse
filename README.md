# Conduse

App web responsivo para gestão do Condomínio Graziela Veloso, preparado para atender vários condomínios com isolamento de dados por tenant.

## Funcionalidades da primeira versão

- Cadastro de moradores por link reutilizável do condomínio. O morador informa nome, e-mail, senha e unidade, confirma o endereço por e-mail e aguarda aprovação da administração.
- Login por e-mail e senha, recuperação e redefinição de senha.
- Reservas dos espaços comuns por dia inteiro, com calendário mensal, edição e cancelamento da própria reserva. O PostgreSQL impede duas reservas ativas para o mesmo espaço e dia.
- Publicação e consulta de demonstrativos, comunicados, atas, histórico de votações e documentos.
- Documentos de moradores e documentos privados da administração, com arquivos em bucket privado e links temporários.
- Administração de cadastros, papéis, unidades e espaços comuns.

## Stack

- Next.js App Router 16, React 19 e TypeScript.
- Tailwind CSS 4, com componentes e estilos acessíveis para a interface minimalista.
- Supabase Auth, PostgreSQL com RLS e Storage privado.
- Vercel com funções na região `gru1`, Speed Insights para Web Vitals; o projeto Supabase está em `sa-east-1`.

O desenho detalhado, as tabelas e os limites de acesso estão em [docs/architecture.md](docs/architecture.md). Requisitos e fluxos estão em [docs/requirements.md](docs/requirements.md).

## Rodar localmente

Requer Node.js 24 ou versão LTS compatível com Next.js 16.

```powershell
Copy-Item .env.example .env.local
npm install
npm run dev
```

Configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` e `NEXT_PUBLIC_SITE_URL` em `.env.local`. A chave publicável pode estar no navegador; não coloque uma chave `service_role` no frontend ou no repositório. O arquivo `.env.local` é ignorado pelo Git.

## Supabase e administração da plataforma

As migrações deste repositório criam o modelo multi-condomínio, políticas RLS, bucket privado e o condomínio **Graziela Veloso** (`graziela-veloso`). Elas foram aplicadas ao projeto Supabase Conduse em `sa-east-1`.

A única conta autorizada a administrar a plataforma é definida em uma lista de acesso privada no banco. Não existe cadastro público de administrador da plataforma: essa conta é provisionada de forma controlada e usa a tela normal de login. O painel global `/plataforma` permite cadastrar o nome do condomínio, o identificador do link e o e-mail do primeiro administrador. Ao salvar, o Conduse envia um convite Auth por e-mail; a pessoa define o nome e a senha no primeiro acesso. O convite expira em 30 dias e pode ser reenviado ou cancelado.

O administrador local gera um link reutilizável sem cadastrar as unidades antes. O morador informa sua unidade e cria uma conta, ou entra com a conta existente para solicitar outro vínculo. Para uma conta nova, é necessário abrir o link de confirmação no mesmo navegador onde iniciou o cadastro. O vínculo fica pendente até que a administração confira os dados e aprove o pedido; só então o sistema cria ou reutiliza a unidade. Quem tiver vínculo ativo em mais de um condomínio escolhe o acesso em `/condominios`.

Para validar o convite do primeiro administrador, a confirmação de novos moradores e a recuperação de senha no Supabase hospedado:

1. Confirme que o provedor SMTP próprio está ativo em **Authentication → Emails → SMTP Settings**. O SMTP padrão do Supabase tem limites e restringe destinatários; ele não é adequado para convidar endereços externos em produção ([guia oficial](https://supabase.com/docs/guides/auth/auth-smtp)).
2. Em **Authentication → URL Configuration**, defina a URL do app e permita o callback exato da origem usada no navegador: `http://127.0.0.1:3002/auth/callback` ou `http://localhost:3002/auth/callback` (autorize ambos se usar ambos). Em produção, permita `https://SEU-DOMINIO/auth/callback` e configure `NEXT_PUBLIC_SITE_URL` com essa origem. O `supabase/config.toml` configura apenas o Supabase local e não altera a lista do projeto hospedado.
3. A função Edge `send-condominium-admin-invite` usa somente origens locais conhecidas por padrão. Para produção, configure o segredo `CONDUSE_APP_URL` no projeto Supabase com a origem HTTPS da aplicação; a função usa essa origem para validar CORS e montar o callback.
4. Para novos moradores, mantenha **Confirm email** ativado e permita também `<origem>/auth/confirmar-morador` como URL exata de redirecionamento. O template padrão com `ConfirmationURL` serve para o fluxo PKCE. Teste primeiro em uma caixa controlada. Em ambiente local, use [Mailpit](https://supabase.com/docs/guides/auth/testing-auth-flows) para validar sem enviar e-mails reais.
4. Configure as variáveis Supabase no projeto Vercel e publique a aplicação. `vercel.json` direciona as funções para `gru1`.

O app não contém nem recebe uma chave `service_role` no frontend. A função Edge valida a sessão, confirma que o usuário é administrador global e só então pede ao Supabase Auth que envie o convite.

## Migrações

Os nomes e versões locais correspondem ao histórico remoto. Para novas mudanças, gere arquivos com `npx supabase migration new nome_da_migracao`, revise o SQL, depois faça o push para o projeto vinculado com o Supabase CLI. Não edite migrações que já foram aplicadas; crie uma nova. A administração da plataforma fica em funções transacionais com checagem de papel; tabelas internas de convites e allowlist não aceitam acesso direto pela Data API.

## Verificação local

```powershell
npm run lint
npm run typecheck
npm run build
```

Antes do lançamento, complete os fluxos de e-mail com SMTP real e execute a lista de verificação de segurança e desempenho em [docs/requirements.md](docs/requirements.md).

Veja o [plano de homologação e publicação](docs/homologacao.md) para os critérios de liberação.
