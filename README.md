# Conduse

App web responsivo para gestão do Condomínio Graziela Veloso, preparado para atender vários condomínios com isolamento de dados por tenant.

## Funcionalidades da primeira versão

- Cadastro de moradores com nome, apartamento, e-mail e senha; confirmação de e-mail e aprovação da administração.
- Login por e-mail e senha, recuperação e redefinição de senha.
- Reservas dos espaços comuns com calendário mensal, edição e cancelamento da própria reserva e bloqueio de horários sobrepostos no PostgreSQL.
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

O e-mail `lucas.bueno@bubassoftware.com.br` é a única conta autorizada a administrar a plataforma. Não existe cadastro público de administrador da plataforma: essa conta é provisionada de forma controlada e usa a tela normal de login. O painel global `/plataforma` permite cadastrar o nome do condomínio, o identificador do link e o e-mail do primeiro administrador. Ao salvar, o Conduse envia um convite Auth por e-mail; a pessoa define o nome e a senha no primeiro acesso. O convite expira em 30 dias e pode ser reenviado ou cancelado.

Na área de administração de cada condomínio, o administrador cadastra as unidades e gera um link de convite para cada uma. O morador usa o link para criar sua conta ou associar uma conta existente. A unidade vem do convite; cada vínculo aguarda aprovação do administrador local. Uma conta pode participar de vários condomínios. Após entrar, quem tiver mais de um vínculo escolhe o condomínio em `/condominios`.

Para a confirmação e o envio dos convites funcionarem no Supabase hospedado:

1. Configure um provedor SMTP próprio em **Authentication → Emails → SMTP Settings**. O SMTP padrão do Supabase tem limites e restringe destinatários; ele não é adequado para convidar endereços externos em produção ([guia oficial](https://supabase.com/docs/guides/auth/auth-smtp)).
2. Em **Authentication → URL Configuration**, defina a URL do app e permita o callback exato `http://127.0.0.1:3002/auth/callback` para este preview. Em produção, permita `https://SEU-DOMINIO/auth/callback` e configure `NEXT_PUBLIC_SITE_URL` com essa origem. O `supabase/config.toml` configura apenas o Supabase local e não altera a lista do projeto hospedado.
3. A função Edge `send-condominium-admin-invite` usa somente origens locais conhecidas por padrão. Para produção, configure o segredo `CONDUSE_APP_URL` no projeto Supabase com a origem HTTPS da aplicação; a função usa essa origem para validar CORS e montar o callback.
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
