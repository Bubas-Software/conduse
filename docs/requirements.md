# Requisitos — Conduse v1

## Atores

- **Morador pendente:** solicitou vínculo por convite do condomínio, aguarda aprovação e ainda não acessa conteúdo do condomínio. O cadastro não comprova a posse do e-mail informado.
- **Morador aprovado:** membro ativo, associado a uma ou mais unidades.
- **Administrador:** membro ativo com permissão para aprovar cadastros, atribuir papéis, configurar espaços e publicar conteúdo.
- **Administrador da plataforma:** conta allowlisted independente dos condomínios, provisionada sem cadastro público, responsável pelo painel global, pelo cadastro e suspensão reversível de condomínios e pelo convite do primeiro administrador local.

Uma pessoa pode ter uma conta e participar de vários condomínios; após o login, escolhe qual deseja acessar. Uma unidade pode estar associada a diversos moradores, cada um com seu próprio login.

## Requisitos funcionais

| ID | Requisito |
| --- | --- |
| RF-01 | O sistema inicia com o condomínio Graziela Veloso e usa um identificador de condomínio em cada dado operacional. |
| RF-02 | O cadastro de morador exige um link reutilizável de convite do condomínio e coleta nome, e-mail, senha e unidade. O vínculo começa pendente, e a aprovação só é permitida depois de confirmar o endereço por e-mail. |
| RF-03 | O login usa apenas e-mail e senha; a tela oferece o botão **Esqueci minha senha** para recuperar o acesso. |
| RF-04 | A administração aprova ou recusa solicitações. Ao aprovar, confere a unidade informada, cria ou reutiliza seu cadastro e atribui o papel autorizado. |
| RF-05 | O calendário mensal lista reservas por espaço e dia, com motivo e identificação do solicitante. |
| RF-06 | Moradores criam, editam e cancelam suas próprias reservas por dia inteiro. Dias livres no espaço escolhido são confirmados imediatamente. |
| RF-07 | O banco rejeita uma segunda reserva ativa no mesmo espaço e dia, inclusive quando duas solicitações são simultâneas. |
| RF-08 | A administração cria e pausa espaços comuns, configura horário de funcionamento, capacidade e regras, e pode gerir reservas. O formulário da reserva não solicita quantidade de convidados. |
| RF-09 | A administração publica demonstrativos por período, resumo financeiro e anexos; membros aprovados consultam. |
| RF-10 | A administração publica e edita comunicados e atas; membros aprovados consultam. |
| RF-11 | A administração registra resultados e anexos de votações passadas; não há votação eletrônica nesta versão. |
| RF-12 | Documentos são publicados para membros aprovados ou exclusivamente para administradores. |
| RF-13 | Arquivos ficam em bucket privado, com autorização do condomínio e links temporários. |
| RF-14 | A conta global autorizada acessa um painel para listar condomínios e seus totais agregados sem consultar conteúdo privado dos moradores. |
| RF-15 | A administração da plataforma cadastra condomínio, identificador de link e e-mail do primeiro administrador; não solicita unidade. |
| RF-16 | O sistema envia por e-mail um convite de primeiro administrador, válido por 30 dias, que só libera o papel após confirmação do mesmo endereço. Não há formulário público para elevar a conta a administrador global ou local. |
| RF-17 | A conta global tem papel próprio, fora de `memberships`, e não recebe acesso automático a documentos ou operações condominiais. |
| RF-18 | Administradores locais geram um link reutilizável de convite por condomínio sem pré-cadastrar unidades. Gerar outro link revoga o anterior. |
| RF-19 | Após login, uma pessoa com vínculos em mais de um condomínio escolhe qual deseja acessar; as consultas e permissões permanecem isoladas por condomínio. |

## Requisitos não funcionais

- Interface responsiva, minimalista, em português do Brasil e com exibição de horários no fuso de Brasília.
- Uso por teclado, foco visível, rótulos de formulário, contraste legível e suporte a movimento reduzido.
- Acesso autenticado validado no servidor; RLS e privilégios explícitos protegem os dados mesmo quando chamadas chegam diretamente pela Data API.
- Cada consulta operacional é filtrada por condomínio; nenhuma resposta autenticada é compartilhada em cache entre usuários.
- Agenda é limitada ao mês solicitado e listas têm ordenação e limite de resultados. Índices cobrem condomínio, status, datas, autor e relacionamentos.
- Uploads são enviados do navegador autenticado ao Storage para não passar arquivos grandes pelas Server Actions. Limite: oito arquivos por publicação, 15 MB cada, PDF, CSV, planilha ou imagem JPEG/PNG.
- Erros de formulário e estados vazios dão instruções claras. A plataforma deve acompanhar erros de execução e as métricas de carregamento das telas principais.

## Fora de escopo nesta versão

- Lançamentos contábeis completos, emissão de boletos e conciliação bancária.
- Votação dentro do app.
- Aplicativo nativo, notificações por WhatsApp e API pública para terceiros.

## Critérios de aceite para o lançamento

- Confirmar que rotas públicas de cadastro de administrador global ou local não estão disponíveis; validar convite de primeiro administrador por e-mail e acesso negado com e-mail divergente ou convite expirado.
- Confirmar cadastro de morador por link reutilizável do condomínio usando caixa de teste. A aprovação é bloqueada antes da confirmação do e-mail, que não libera por si só o acesso; o vínculo continua pendente até a aprovação. Testar recusa e criação ou reutilização da unidade. Testar separadamente login, recuperação por e-mail e redefinição da senha.
- Confirmar a proteção do painel global, criação e suspensão de condomínios e que a conta global não acessa conteúdo condominial.
- Criar vínculos de teste em dois condomínios e conferir o seletor após login e o isolamento de dados entre as rotas.
- Conferir que morador altera somente a própria reserva e que administradores podem moderar, publicar e gerenciar espaços.
- Testar duas reservas concorrentes no mesmo espaço e dia: apenas uma deve ser confirmada.
- Criar dois condomínios de teste e comprovar que membros de um não leem dados, reservas, metadados ou arquivos do outro.
- Testar leitura de anexos de morador e de administração com ambas as funções, além de links expirados.
- Revisar Supabase Security Advisor e Performance Advisor após uso representativo, e medir LCP/INP/CLS e erros de servidor antes da abertura geral.

## Dependências de implantação

Valide a entrega pelo SMTP próprio configurado no painel do Supabase. Em ambientes novos, configure um provedor transacional; o SMTP padrão tem limites e restringe destinatários externos. A origem do app também precisa constar na allowlist de Auth e no segredo Edge `CONDUSE_APP_URL`. A conta global fica na allowlist privada do banco e é provisionada por um processo controlado. O convite do primeiro administrador e a recuperação de senha usam e-mail. O convite de morador é um link gerado e compartilhado pela administração local.
