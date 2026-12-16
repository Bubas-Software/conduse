# Conduse · Guia de interface

A referência visual é a entrada de um prédio brasileiro. O arco duplo do símbolo lembra uma passagem e o ponto laranja representa uma pessoa. A fachada usa varandas, vegetação e cobogós. Use a cena completa no acesso e na página pública. Nos painéis de moradores e administração, recorte a fachada ao lado da ação principal. Nas telas de trabalho, deixe o espaço para avisos, datas e valores.

## Decisões da primeira revisão

| Prioridade | Onde | Antes | Decisão e motivo |
| --- | --- | --- | --- |
| Alta | Painel do condomínio | O total parava em cinco | Pedir a contagem completa e trazer só os três próximos eventos. O morador precisa distinguir quantidade de prévia. |
| Alta | Login e navegação | Instruções de 10 px e cinza sobre verde escuro | Usar textos auxiliares maiores e cores semânticas sobre fundo claro. Manter o foco visível e o nome dos controles de ícone. |
| Média | Login | Slogan maior que o formulário e recuperação depois do botão | Dar prioridade à entrada. Colocar a recuperação junto da senha e explicar o convite no primeiro acesso. |
| Média | Visão geral | Cartões repetiam títulos e descrições | Agrupar os totais navegáveis em uma faixa e separar os avisos pela data e pelo título. |
| Média | Marca | Letra em quadrado e círculos de fundo | Usar o portal e a fachada originais. Manter o símbolo visível no celular. |

## Sistema

- A cor do texto é azul-marinho `#16294A`. Use o azul `#244CC5` para ações, links e seleção. O laranja `#E66A39` é um detalhe da marca. Reserve o vermelho para falha ou ação destrutiva. Explique o estado por escrito.
- Marfim `#FCFAF5` no acesso, fundo `--canvas` no trabalho e branco nas superfícies. Consulte os tokens em `src/app/globals.css` antes de criar cores.
- Fraunces 480–490 nos títulos de página. DM Sans para leitura e controles. Use 16 px nos campos, 14 px nas ações e 12 px como mínimo para metadados. Valores alinhados usam algarismos tabulares.
- Use espaços de 8, 16, 24 e 32 px para separar elementos, grupos e seções. Cantos de 10 px nos controles, 14 px nos painéis e 22 px na ilustração grande.
- Use verbos específicos. Em uma falha, diga o que a pessoa pode fazer. Mostre o condomínio ativo antes de ações que mudam dados. Evite mensagens sobre a implementação.
- Use links para navegar e botões para ações. Preserve rótulos, foco, operação por teclado e movimento reduzido. Prefira listas para séries de registros e cartões para grupos independentes.

## Varanda

O login usa a composição Varanda. Em telas largas a ilustração fica ao lado do formulário. Até 760 px ela vira uma faixa acima da marca. A mesma composição atende às demais telas de acesso.

## Como avaliar mudanças futuras

Compare referências pelo problema que resolvem. Para a agenda, observe como calendários indicam ocupação de vários espaços no mesmo dia. Para aprovação, compare nome, unidade e situação com uma fila de solicitações. Não replique um componente sem adaptar o conteúdo e os estados.

Acompanhe a primeira entrada, a escolha entre dois condomínios, uma reserva ocupada e uma aprovação. Registre cliques sem resposta, dúvidas, retornos e tempo até concluir. Revise os estados vazio, com dados longos, carregando e com falha em 320 px e com zoom de 200%. Essas tarefas formam o roteiro de validação, não resultados de pesquisa.
