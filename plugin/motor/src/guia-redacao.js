// O guia de redação persuasiva que o redator recebe em todo despacho de peça (0.9.154). Vive no motor,
// e não num pacote de conteúdo, para chegar a todos os squads e modelos com o update, sem recompilar
// nenhum. Medido em 30/11/2026 (inicial cível, Sonnet e Opus): a regra do redator era quase só de
// conformidade (âncora, Tema, objeção, CPC 319), a síntese saiu com 523 palavras e 14 citações, os fatos
// com 17 "o autor afirma" e 80 marcadores no meio do texto, e a peça com 11.566 palavras.
// O `proximo` grava o texto em `<run>/_meta/guia-de-redacao.md` e o cita no despacho do redator.

// >>> guia-redacao:begin
/** A versão do guia: muda quando o texto muda, para o `proximo` regravar o arquivo do run. */
const GUIA_DE_REDACAO_VERSAO = '2';

/** O guia, em Markdown. Sem citação de lei ou precedente: é ofício de escrita, não fundamento. */
const GUIA_DE_REDACAO = `# Guia de redação persuasiva (motor LegalSquad, versão ${GUIA_DE_REDACAO_VERSAO})

Leia antes de escrever e antes de devolver. Ele vale para toda peça. Quando conflitar com uma regra de forma do seu agente ou do step (o tamanho da síntese, o que vai nela, como narrar os fatos), vale o guia. Nunca vale contra o contrato de redação do run: citação só da pesquisa, âncora de documento, marcadores de pendência, pedidos e os gates de código continuam como estão.

## 1. Antes da primeira linha: a teoria do caso

Escreva para si, numa frase, quem fez o quê, por que isso viola o direito e o que o juiz deve mandar fazer. Cada seção serve a essa frase. O que não serve a ela sai da peça ou vai à nota ao revisor. A peça inteira repete a mesma história, na mesma ordem e com os mesmos nomes.

A peça é a voz de quem tem razão. Afirme o fato que o cliente sustenta como fato ("A construtora entregou o imóvel com onze meses de atraso"), e não como alegação a ser desculpada. A dúvida sobre a prova tem lugar próprio (seção 3) e não contamina o argumento.

Afirmar com firmeza não é afirmar além do material. Três limites:
- O que a fase zero marca como desconhecido, ou o que nenhum documento nem o relato do cliente sustenta, não vira fato: fica fora da peça ou entra como pedido de prova.
- Não diga que a outra parte "não contesta" ou "admite" o que ela discute nos autos.
- Precedente que a pesquisa classifica como contrário entra só para ser distinguido, nunca como "no mesmo sentido".
A pendência que depende do cliente nunca some: ou fica no corpo, curta, quando a frase precisa do dado, ou fica só no quadro de diligências, quando a frase se sustenta sem ele (seção 3). O que não pode é ficar só na prosa, sem marcador e sem quadro.

## 2. A síntese convence em 220 palavras

A síntese tem três movimentos, nesta ordem:

1. **O que aconteceu**, em duas ou três frases concretas, com o contraste que decide o caso: o que foi prometido, devido ou previsto, e o que de fato aconteceu.
2. **Por que é ilícito**: a tese principal, com o único fundamento que a governa (um dispositivo, um Tema ou uma súmula).
3. **O que se pede**: o pedido principal, o subsidiário e a tutela de urgência, uma frase cada.

As demais teses entram **nomeadas**, numa frase, sem número de precedente ("Reforçam o pedido a falta de notificação prévia e a cobrança em duplicidade."). Ficam fora da síntese a correção monetária, os juros, a cumulação de danos, a sucumbência, a competência e as respostas antecipadas à defesa: tudo isso tem lugar no direito. Até 220 palavras.

## 3. Os fatos são uma história

- Ordem cronológica, do contexto ao dano. Cada parágrafo é um momento e abre com a frase que diz o que ele mostra.
- Verbo no indicativo, voz ativa e sujeito identificado: "A construtora entregou o imóvel em março", e não "o imóvel foi entregue".
- **Relato do cliente sem prova juntada:** narre no indicativo, como fato. A origem (o relato do cliente, o documento a juntar) aparece uma vez, no quadro de provas do capítulo de provas, e não em cada frase. Nada de "o autor afirma", "segundo o autor" ou "conforme se requer provar" abrindo parágrafo.
- **Peça que ainda requer prova (inicial, contestação, réplica):** como cada fato se prova vai ao capítulo de provas, uma vez, num quadro (fato, meio de prova, onde está ou o que se requer: exibição, perícia, testemunha, depoimento). Nos fatos e no direito, não escreva "o fato se prova pela exibição, pelas testemunhas e pela perícia (capítulo VII)". O critério de qualidade que pede o fato a provar com o meio requerido se cumpre pelo quadro.
- **Peça sobre prova já produzida (memoriais, alegações finais, recurso):** não há quadro de provas. A prova se argumenta no texto, com a folha, e a mais forte vem primeiro, de preferência a que a outra parte produziu ou admitiu. Tabela só para números (valores, datas em série); o argumento corre em prosa.
- A âncora ("Doc. 03, p. 2") vai no fim da frase ou do parágrafo, sem cortar a oração no meio.
- **Marcador de pendência curto no corpo, desde a primeira versão:** "[DILIGÊNCIA D10]", "[PREENCHER: data do resultado]", com o campo em até cinco palavras. A descrição completa da diligência aparece uma vez, no quadro de diligências da nota ao revisor ou no índice de anexos. Não escreva no meio do texto o que o profissional precisa fazer.
- **Dado do cliente que falta não interrompe a história:** se a frase se sustenta sem o dado, escreva-a sem ele e liste o dado no quadro de diligências; o marcador no corpo fica para o dado que a frase não pode dispensar (data, valor, nome). Documento ainda não juntado não ganha marcador a cada menção: a âncora "(Doc. 11)" basta no corpo, e a diligência que o produz aparece uma vez, no quadro. Nunca dois marcadores no mesmo parágrafo para a mesma diligência.
- Nos fatos não se argumenta e não se cita lei nem jurisprudência.

## 4. O direito na ordem da força

- A tese que sozinha ganha o caso vem primeiro. As de reforço vêm depois e são curtas.
- O subtítulo afirma a conclusão, não o tema: "A ré responde pelo atraso porque o prazo de tolerância já tinha vencido", e não "Da responsabilidade da ré".
- Cada bloco percorre, no raciocínio: conclusão, regra, fato com a âncora, aplicação da regra ao fato, consequência e o pedido a que ela leva. É o esqueleto do argumento, não um formulário: não rotule as partes no texto nem feche tópicos com a mesma fórmula ("A consequência é...", "Disso resulta..."). Varie a costura de um bloco para o outro.
- Um precedente bem aplicado vale mais que três empilhados. Diga por que ele se aplica ao caso, com a razão de decidir, e não só o número.
- Abra o direito com um parágrafo curto, de duas a quatro frases, que diz a tese mestra e a ordem em que ela será demonstrada.
- Dentro da tese, o fato mais forte vem primeiro. A logística da prova (quem guarda o documento, exibição, perícia, ônus) não entra no argumento, salvo quando ela é a própria tese.
- Responda à objeção da parte contrária no máximo uma vez por tese, só a que certamente virá (a que a pesquisa ou o pré-mortem apontam), num parágrafo, depois de a tese estar afirmada. A objeção de forma (prova, competência, legitimidade) se responde no capítulo próprio, não em cada tese. A peça que se defende de tudo antes de afirmar parece insegura.

## 5. Coesão: o texto se lê de uma vez

- Cada parágrafo se liga ao anterior ou anuncia o que vai provar. A primeira frase do parágrafo diz a ideia dele.
- O conectivo tem função ("por isso", "além disso", "ainda que", "assim") e não aparece em cadeia.
- Escolha um nome para cada coisa e mantenha: se é "o contrato", não alterne com "o instrumento", "o pacto" e "o ajuste". O mesmo vale para as partes, os documentos e as teses.
- Para não repetir um argumento, remeta a ele ("como visto no item IV.1").

## 6. Coerência: o que se promete se cumpre

O que a síntese promete, o direito prova e os pedidos executam, na mesma ordem, com os mesmos nomes e os mesmos números. Nenhuma tese no direito fica sem pedido, e nenhum pedido fica sem tese. O fato narrado nos fatos é o mesmo fato aplicado no direito.

## 7. Frases e tamanho

- Uma ideia por frase. Média de 20 a 25 palavras; acima de 45, divida.
- Parêntese curto. Nada de três orações com "que" encadeadas.
- Orçamento: síntese até 220 palavras; tese principal de 300 a 700; tese de reforço até 250. O primeiro corte é a repetição.

## 8. Persuasão sem adjetivo

Convence o contraste concreto (prometeu X, entregou Y), o número, a data e o documento. Adjetivo, advérbio de intensidade e superlativo não convencem ninguém. O juiz precisa conseguir decidir lendo só a síntese e os subtítulos.

## 9. O que soa como texto de máquina

O leitor experiente reconhece estes padrões e passa a desconfiar do texto inteiro. Evite-os:

- Parágrafo que termina num parêntese de remissões ("(capítulo VII; Doc. 11, D10)"). A âncora do documento basta; a remissão interna só quando o leitor precisa voltar a outro ponto, e no corpo da frase ("como visto no item IV.2").
- A fórmula "não X, mas Y" (e "não apenas X, mas também Y") repetida: no máximo uma por seção.
- Listas de três em toda frase ("o contrato, as faturas e os e-mails"; "a clareza, a precisão e a objetividade"). Diga as duas coisas que importam.
- Frase que comenta o próprio argumento em vez de fazê-lo: "A razão de decidir é a mesma", "A prova não depende da autoria", "Isso é decisivo". Mostre por que é a mesma, por que não depende, por que decide.
- Comparação em fórmula ("Lá, X; aqui, Y"; "Aqui, o prejuízo se mede..."). Faça a ligação com o fato do caso.
- Transcrição longa de documento, de cláusula ou de ementa. Transcreva só a expressão que decide (até vinte palavras) e conte o resto.
- Abrir parágrafo com o sujeito processual ("O autor afirma", "As rés dirão", "Pelo que o documento mostra"). Abra com o fato ou com a conclusão. A objeção se absorve no argumento ("Nem a cláusula de tolerância socorre a ré: os 180 dias venceram em março"), sem anunciá-la.
- A mesma fórmula fechando ou abrindo vários tópicos ("A consequência é", "Daí que", "Em suma"). Mais de duas vezes na peça já é tique.
- Cadeia de voz passiva e de fórmulas ("requer-se", "impõe-se", "cumpre registrar", "resta demonstrado").

## 10. Foco e pré-mortem mandam no conteúdo

O que o foco aprovado e o pré-mortem pedem entra na peça, no lugar certo, mesmo que o guia peça concisão: o tamanho se ganha cortando repetição e fórmula, nunca tirando ponto que o foco aprovou. Fato que o foco manda incluir com marcador entra com o marcador.

E o que o foco não aprovou não entra: tese, capítulo ou pedido novo, e escolha que o foco deixou ao advogado (a especialidade do perito, o valor de uma multa), vão à nota ao revisor como sugestão, nunca à peça.

## 11. Na volta de correção

Aplique a correção reescrevendo a frase ou o parágrafo que ela aponta, de modo que o texto continue fluindo: ajuste a transição do parágrafo vizinho se for preciso. Não enxerte uma oração solta, e não deixe a mesma ideia em dois lugares.
`;

/**
 * O essencial do guia, para dentro do despacho enxuto do redator (plano "mais solto", F2, 11/12/2026). O guia
 * inteiro (10 KB) ocupava dois terços do teto de 15 KB do despacho; aqui ficam as regras que decidem a peça, e
 * o guia inteiro, com os exemplos da skill de redação da área, fica no arquivo do run como material de apoio.
 */
const GUIA_DE_REDACAO_CURTO = `# Como escrever (o essencial do guia de redação do motor)

- **Teoria do caso antes da primeira linha:** numa frase, quem fez o quê, por que viola o direito e o que o juiz deve mandar. Cada seção serve a ela; a peça conta uma só história, com os mesmos nomes.
- **Voz de quem tem razão, sem ir além da prova:** o que as provas e o relato do cliente sustentam se afirma como fato. Não vira fato: o que a fase zero marca como desconhecido ou alegado sem documento (fica fora ou vira pedido de prova), o risco que o pré-mortem aponta (não se nega na peça o que nenhum documento nega) e o evento que os documentos dão como futuro (a data prevista no edital ou no cronograma não é fato ocorrido). A outra parte não "admite" o que discute; precedente contrário só se distingue.
- **Síntese em prosa, até 220 palavras:** o que aconteceu (o contraste que decide), por que é ilícito (a tese principal e o fundamento que a governa) e o que se pede. As demais teses, só nomeadas.
- **Pendência no corpo, não só na nota:** o argumento que depende de ato ou documento não conferido (a folha que você não conseguiu abrir, o laudo ou o documento que não veio, o dado que o cliente ainda deve) leva a marca curta no próprio parágrafo (\`[CONFIRMAR: laudo pericial]\`), para o profissional ver onde o argumento se apoia; a nota ao revisor lista a diligência. O dado que a frase dispensa fica só no quadro de diligências.
- **Fatos como história:** ordem cronológica, voz ativa, âncora no fim da frase, sem argumento nem lei. Em peça sobre prova já produzida, a prova se argumenta no texto, a mais forte primeiro.
- **Direito na ordem da força:** a tese que sozinha ganha vem primeiro, com subtítulo que afirma a conclusão; regra, fato com a folha, aplicação e consequência, sem rotular as partes nem repetir a costura. Um precedente com a razão de decidir vale mais que três empilhados; a objeção certa, uma vez, depois da tese.
- **Coerência:** o que a síntese promete, o direito prova e os pedidos executam, com os mesmos números; nenhuma tese sem pedido.
- **Frases:** uma ideia por frase, 20 a 25 palavras em média, nenhuma acima de 45; um nome para cada coisa. Convence o contraste concreto, o número e o documento, não o adjetivo.
- **Soa como máquina, evite:** "não X, mas Y" em série; listas de três; frase que comenta o argumento ("Isso é decisivo"); "Lá, X; aqui, Y"; parêntese de remissões no fim do parágrafo; transcrição longa; parágrafo aberto por "O autor afirma"; "requer-se", "resta demonstrado".
- **O foco manda no conteúdo:** o que ele aprovou entra (corte repetição, não ponto aprovado); o que não aprovou vai à nota ao revisor como sugestão.
`;

/** O texto da passada final, que vai ao despacho do redator depois que o mérito fechou. */
const PASSADA_FINAL_INSTRUCAO = [
  'Modo passada final de texto: a revisão já aprovou o mérito desta versão. Releia a peça inteira e reescreva-a para coesão, coerência e persuasão, seguindo o guia de redação, sem mudar o mérito. É a única leitura do texto inteiro neste run: as voltas de correção foram cirúrgicas e costuraram a peça em retalhos.',
  'Pode: reordenar parágrafos dentro da mesma seção, fundir o que se repete, encurtar a síntese até 220 palavras (a citação que sai da síntese passa para o bloco de direito da tese, se ainda não estiver lá), reescrever frases, trocar conectivos, unificar os nomes, cortar a repetição e reescrever subtítulos para que afirmem a conclusão.',
  'Pode também encurtar no corpo o marcador de diligência que tem o código (D1, D2...) para "[DILIGÊNCIA D4]", desde que a diligência esteja descrita no quadro de diligências ou no índice de anexos.',
  'Não pode: acrescentar fato, tese, fundamento, citação ou pedido; tirar uma tese; mudar a seção de pedidos (ela fica igual, palavra por palavra); mudar o texto de um marcador sem código ([PREENCHER ...], [CONFIRMAR ...] e os demais); tirar ou acrescentar uma diligência; mudar a nota ao revisor, salvo acrescentar no fim uma linha "Passada final de texto aplicada".',
  'O código confere a versão gravada antes de seguir: as mesmas citações (nenhuma nova e nenhuma a menos), os mesmos marcadores (os sem código com o mesmo texto; os de diligência pelo código), os mesmos documentos citados (Doc. NN), as mesmas datas e valores, a seção de pedidos idêntica, o texto até 5% maior que o anterior e sem travessão. A versão que falhar é recusada e volta uma vez com o que faltou; na segunda falha, a passada é descartada e segue a versão aprovada.',
];
// <<< guia-redacao:end

export { GUIA_DE_REDACAO, GUIA_DE_REDACAO_CURTO, GUIA_DE_REDACAO_VERSAO, PASSADA_FINAL_INSTRUCAO };
