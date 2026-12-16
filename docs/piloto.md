# Conduse: critérios de aceite do primeiro piloto

**Em 15/12/2026: avançar na homologação; não abrir acesso a um cliente real ainda.** O teste isolado usa dados fictícios e capta o e-mail localmente. O ambiente hospedado exige uma rodada própria.

## Escopo recomendado

Um condomínio, um administrador, poucos moradores voluntários e um espaço comum. O piloto mantém os módulos configurados (comunicados, prestação de contas, atas, votações, documentos e anexos) e suas permissões. Validar os fluxos com dados fictícios antes de usar documentos ou anexos reais.

| Critério | Evidência e estado | Próximo passo |
| --- | --- | --- |
| Cadastro por convite, confirmação e aprovação de morador em etapas distintas | Passou no navegador e PostgreSQL isolados | Repetir na origem estável, com caixa de homologação |
| Recuperação de senha e convite do primeiro administrador local | Passaram no navegador com e-mail capturado; função de envio executada por adaptador local | Confirmar entrega, origem e configuração da função hospedada |
| Administrador global inicial | Convite controlado para endereço em lista privada, sem cadastro público; navegador confirmou fluxo completo | Provisionar na origem certa somente após homologação e confirmação do responsável |
| Reservar, editar, cancelar e evitar duplicidade | Passaram no navegador; disputa deixou uma única reserva ativa | Smoke em homologação com dados fictícios |
| Privacidade da agenda e do diretório | A agenda mostra detalhes somente ao autor e à administração do condomínio. Aos outros moradores, mostra apenas espaço e dia ocupados. O resumo do painel mostra ocupação sem identificar quem reservou. | Confirmar na mesma data com autor, outro morador e administração local; checar que um segundo condomínio não recebe os dados. Conferir que a contagem do painel não se limita aos três itens da prévia. |
| Documentos | Políticas do banco passaram e bucket hospedado está privado; download e expiração não foram homologados | Testar por papel, troca de visibilidade, expiração e negação fora do condomínio |
| Liberação coordenada | Fechar ou mesclar um PR não muda a versão nem as políticas da homologação | Conferir a versão publicada e o estado do cadastro legado; alinhar app e banco antes de abrir novos acessos |
| Operação | Restauração testada em ambiente isolado | Confirmar na homologação a origem HTTPS, a rotina de backup, os alertas e o contato de suporte |
| Entrada do primeiro cliente | Nenhum cliente convidado ou cadastro real usado nesta rodada | Confirmar condomínio, responsável e canal; enviar só após aceite e autorização |

## Ordem de execução

1. Preparar domínio e ambiente de homologação isolados. Não reutilizar o banco reativado sem confirmar que os registros existentes são fictícios e não atendem outro app. Não colocar chaves administrativas no frontend.
2. Exportar estado de teste e verificar restauração em destino separado. A volta do aplicativo não reverte alterações do banco; não recolocar o endpoint de cadastro legado como condição de rollback.
3. Publicar a versão do app e alinhar as migrações e a situação do cadastro legado. Conferir na origem da homologação que a versão e as regras de acesso correspondem ao aprovado.
4. Ajustar callbacks da origem HTTPS, testar remetente e entrega na caixa de homologação e validar convites, confirmação, reservas e visibilidade com dados fictícios. Confirmar logs sem conteúdo pessoal e sem tokens.
5. Só depois aprovar deploy e convidar um pequeno grupo. Confirmar quem atende incidentes e quem pode interromper o piloto. Se houver falha de sessão, acesso cruzado ou duplicidade, suspender adesão e retornar à opção validada.

### Se a homologação usou o modo antigo de apenas reservas

Mesclar este PR não reabre os módulos de um ambiente em execução. Antes de publicar o piloto completo, confira se a homologação usou `CONDUSE_PILOT_SCOPE=reservations` ou aplicou o script antigo. Se houver essas restrições, remova a variável do ambiente de homologação e, na mesma janela de publicação, retire somente as políticas `conduse_pilot_disable_content` nas tabelas `financial_reports`, `announcements`, `meeting_minutes`, `vote_history`, `documents` e `file_assets`, e `conduse_pilot_disable_files` em `storage.objects`. Preserve as políticas regulares de cada módulo, os registros e o bucket privado. Confirme novamente os módulos e a agenda com contas fictícias antes de convidar um cliente.

## Responsáveis

Liderança mantém escopo e aceite; desenvolvimento corrige falhas; QA executa as jornadas e anota evidência; segurança revisa isolamento e exposição; infraestrutura confirma domínio, e-mail, operação e rollback. Alfred cruza as evidências e registra a decisão de liberação. Lucas não precisa executar os testes; só precisa aprovar o ambiente e indicar o primeiro cliente e o contato autorizado quando houver condições de convidá-lo.
