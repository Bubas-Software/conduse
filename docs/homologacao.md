# Conduse: plano de homologação e publicação

O objetivo é aprovar um candidato em ambiente de homologação antes de publicar. Comece pela branch de prontidão do PR #1; use um projeto e contas de teste, ou confirme que o projeto reativado pode receber dados fictícios antes de qualquer gravação. Não copie dados de moradores para o ambiente de testes.

## 1. Preparar ambiente e registrar a revisão

- Registre o commit, a URL do ambiente, a região do banco e a data do teste. Rode `npm ci`, `npm test`, `npm run lint`, `npm run typecheck` e `npm run build`.
- Confirme o projeto correto no Supabase e o estado ativo; depois confira o histórico das migrações, a presença da função Edge de convite e o bucket privado, sem ler registros de moradores. Divergência entre migrations locais e remotas precisa ser analisada antes de qualquer aplicação.
- Confira as três variáveis descritas no README, o callback exato da origem de teste e o SMTP. Use apenas a chave publicável no cliente e não registre chaves, tokens, URLs temporárias ou dados pessoais.

## 2. Testar com dados fictícios

| Fluxo | Como aprovar |
| --- | --- |
| Sessão e recuperação | Login válido; erro claro para dados inválidos; rota privada sem sessão redireciona; e-mail de recuperação chega à caixa controlada e o link leva de volta à origem de homologação. |
| Primeiro administrador | Convite enviado a uma caixa controlada pelo administrador da plataforma; aceitar, criar senha e acessar o condomínio correto. Uma conta comum não pode convidar administradores globais. |
| Morador | Abrir o link reutilizável, solicitar vínculo, conferir estado pendente, aprovar como administrador local e repetir com um convite inválido e uma conta já existente. |
| Reservas | Criar, editar e cancelar reserva própria. Duas sessões fictícias disputando o mesmo espaço/dia não podem confirmar duas reservas ativas. Data inválida deve ser rejeitada, e as datas respeitam São Paulo. |
| Isolamento | Use duas contas e dois condomínios fictícios. Uma conta não pode ver, baixar ou modificar reservas, documentos ou registros do outro condomínio. Verifique também negação para perfil sem permissão. |
| Documentos e demonstrativos | Acessos esperados funcionam; documento privado não abre para visitante nem usuário do outro condomínio; link temporário não substitui controle de acesso. |
| Interface | Verifique login, navegação, calendário, documentos e estados vazio/erro em desktop e celular; confirme que o fluxo principal funciona por teclado. |

Registre resultado e evidência por cenário, evitando dados sensíveis. Falhas de acesso, recuperação de senha, isolamento ou conflito de reservas bloqueiam a liberação.

## 3. Checklist para liberar

1. Aprovar o PR após a verificação do candidato e fechar os bloqueios acima.
2. Confirmar domínio HTTPS, política de acessos, callback, remetente e capacidade de enviar e-mail na configuração final. Conferir se `CONDUSE_APP_URL` da função Edge corresponde à origem aprovada.
3. Revisar plano de backup/restauração e de retorno à versão anterior. Confirmar que mudanças de dados futuras são compatíveis com o rollback.
4. Fazer deploy somente após aprovação do ambiente final. Rodar um smoke test pós-deploy com contas de teste, acompanhar autenticação, entregas de e-mail e erros iniciais, e interromper a liberação se aparecer falha crítica.

## Estado de partida

Encontrar as variáveis locais e abrir a tela de login não substitui autenticação real. Enquanto o projeto estiver reativando, registre os testes que independem dele e mantenha os fluxos com gravação como pendentes. Nenhum teste deve enviar e-mail a moradores reais.
