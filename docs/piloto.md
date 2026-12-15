# Conduse: critérios de aceite do primeiro piloto

**Em 15/12/2026: avançar na homologação; não abrir acesso a um cliente real ainda.** O teste isolado usa dados fictícios e capta o e-mail localmente. O ambiente hospedado exige uma rodada própria.

## Escopo recomendado

Um condomínio, um administrador, poucos moradores voluntários e um espaço comum. O teste principal é entrar por convite, aprovar o acesso e fazer uma reserva sem conflito. Não levar documentos, demonstrativos ou anexos reais antes de validar a entrega privada de arquivos. Se os módulos ficarem fora do piloto, restringir também as ações, rotas e acesso aos dados, não só o menu.

| Critério | Evidência e estado | Próximo passo |
| --- | --- | --- |
| Cadastro por convite, confirmação e aprovação de morador em etapas distintas | Passou no navegador e PostgreSQL isolados | Repetir na origem estável, com caixa de homologação |
| Recuperação de senha e convite do primeiro administrador local | Passaram no navegador com e-mail capturado; função de envio executada por adaptador local | Confirmar entrega, origem e configuração da função hospedada |
| Administrador global inicial | Convite controlado para endereço em lista privada, sem cadastro público; navegador confirmou fluxo completo | Provisionar na origem certa somente após homologação e confirmação do responsável |
| Reservar, editar, cancelar e evitar duplicidade | Passaram no navegador; disputa deixou uma única reserva ativa | Smoke em homologação com dados fictícios |
| Privacidade da agenda e do diretório | Banco limita o cadastro/listagem aos vínculos da conta; calendário e painel mostram só ocupação de terceiros | Confirmar no candidato hospedado com usuários de dois condomínios |
| Documentos | Políticas do banco passaram e bucket hospedado está privado; download e expiração não foram homologados | Testar por papel, troca de visibilidade, expiração e negação fora do condomínio |
| Liberação coordenada | Ainda não confirmada. Edge legada ativa e migrações novas não aplicadas no projeto reativado | Ensaiar em projeto separado e manter a função antiga desativada antes de abrir cadastro |
| Operação | Sem origem HTTPS estável, restauração testada e monitoramento comprovado | Preparar origem dedicada, backup/restore, alertas de erro e contato de suporte |
| Entrada do primeiro cliente | Nenhum cliente convidado ou cadastro real usado nesta rodada | Confirmar condomínio, responsável e canal; enviar só após aceite e autorização |

## Ordem de execução

1. Preparar domínio e ambiente de homologação isolados. Não reutilizar o banco reativado sem confirmar que os registros existentes são fictícios e não atendem outro app. Não colocar chaves administrativas no frontend.
2. Exportar estado de teste e verificar restauração em destino separado. A volta do aplicativo não reverte alterações do banco; não recolocar o endpoint de cadastro legado como condição de rollback.
3. Liberar a versão do app, as migrações e a Edge legada desativada de forma coordenada; verificar em leitura segura que o estado hospedado corresponde ao aprovado.
4. Ajustar callbacks da origem HTTPS, testar remetente e entrega na caixa de homologação e validar convites, confirmação, reservas e visibilidade com dados fictícios. Confirmar logs sem conteúdo pessoal e sem tokens.
5. Só depois aprovar deploy e convidar um pequeno grupo. Confirmar quem atende incidentes e quem pode interromper o piloto. Se houver falha de sessão, acesso cruzado ou duplicidade, suspender adesão e retornar à opção validada.

## Responsáveis

Liderança mantém escopo e aceite; desenvolvimento corrige falhas; QA executa as jornadas e anota evidência; segurança revisa isolamento e exposição; infraestrutura confirma domínio, e-mail, operação e rollback. Alfred cruza as evidências e registra a decisão de liberação. Lucas não precisa executar os testes; só precisa aprovar o ambiente e indicar o primeiro cliente e o contato autorizado quando houver condições de convidá-lo.

### Como fechar tecnicamente o escopo de reservas

Em um Supabase **dedicado e vazio**, confirme o projeto, aplique as migrations e rode explicitamente `supabase/pilot/reservations-only.sql`. O script não é uma migration global: cria políticas restritivas no banco sem apagar registros e exige que o bucket esteja privado. Use `CONDUSE_PILOT_SCOPE=reservations` exclusivamente no app daquele piloto. Isso retira os módulos da navegação e bloqueia rotas, publicações e emissão de links de arquivo. As políticas do banco cobrem também o acesso direto à API e ao bucket. Confira que nenhum desses módulos está exposto por Realtime e que não há links assinados anteriores nem dados reais no ambiente dedicado. Nenhuma destas medidas foi aplicada ao ambiente hospedado durante esta rodada.

Para reabrir módulos depois de homologá-los, confirme o escopo aprovado, remova as políticas de nome `conduse_pilot_disable_content` nas seis tabelas listadas no script e `conduse_pilot_disable_files` no Storage, e só então remova a variável do app e repita o smoke de privilégios. Para o rollback da versão durante o piloto, mantenha as políticas restritivas.
