// O bloco do chefe-roteador: o texto que liga o LegalSquad em toda conversa do
// Claude, e que só vale para pedido jurídico ou de gestão de escritório.
//
// Ele chega por dois caminhos, e os dois leem daqui:
//
// - npm (`legalsquad install-global`): gravado entre marcadores no
//   `~/.claude/CLAUDE.md` (ver `ensureGlobalClaudeMd` em install-global.js).
// - plugin do Claude Code: plugin não carrega `CLAUDE.md` (a doc de plugins diz
//   que um `CLAUDE.md` na raiz do plugin não é lido como contexto), então o hook
//   SessionStart do plugin (src/plugin-sessao.js) injeta o bloco como
//   `additionalContext` a cada conversa nova. Quando o bloco do npm já está no
//   `CLAUDE.md` global, o plugin não repete a instrução: injeta só o complemento
//   (onde está o motor do plugin, qual motor o registro da máquina escolheu e como
//   o plugin atualiza).
//
// O texto do npm é o de sempre, byte a byte: mudar este arquivo não reescreve o
// `CLAUDE.md` de ninguém até o próximo `install-global`. O do plugin é escrito à
// parte porque as duas instruções que mudam (onde está o motor e como atualizar)
// atravessam o bloco inteiro; os itens comuns são conferidos pelos testes
// (tests/plugin-nativo.test.js) para não divergir em silêncio.
//
// Bloco enxuto (F1 do plano "mais solto", 11/12/2026). O bloco entra em TODA conversa do Claude,
// jurídica ou não, e tinha 9 KB de procedimento (quase metade do `~/.claude/CLAUDE.md` de um aluno
// com três produtos). Ficou só o roteamento e os inegociáveis, abaixo de 6 KB
// (tests/bloco-enxuto.test.js prende o teto). O detalhe saiu para onde é lido quando serve: o que
// fazer depois do seletor de modelos (confirmar pelo sentido, a ficha da equipe, o onboarding, o
// Arquiteto) vai na própria saída do `squad-modelo --para --json`, no campo `para_o_chefe`
// (`paraOChefe` abaixo); o passo a passo da peça nova, na referência da skill `/legalsquad`; o
// run, no `proximo` do código.
//
// E o chefe conversa (mesma F1): o bloco antigo proibia "visão do caso" fora do squad, "nem na
// conversa", e uma pergunta simples ("qual a melhor tese?") virava montar squad. Agora o chefe
// analisa, discute tese, risco e estratégia e responde na conversa, com o raciocínio inteiro. O que
// continua inegociável: citação por número só depois de conferida no servidor de referência; fato
// só dos autos ou do que o usuário disse; prazo com data pela calculadora; revisão humana; nada
// irreversível sem o sim; e a peça ou entrega final pelo squad.

export const CLAUDE_MD_BEGIN = '<!-- BEGIN LegalSquad (install-global) -->';
export const CLAUDE_MD_END = '<!-- END LegalSquad (install-global) -->';
// Matches a whole LegalSquad block (BEGIN…END). CRLF-tolerant (no ^/$ line
// anchors — those break on Windows line endings). Global so ALL blocks collapse.
export const BLOCK_RE =
  /<!-- BEGIN LegalSquad \(install-global\) -->[\s\S]*?<!-- END LegalSquad \(install-global\) -->/g;

/** O `CLAUDE.md` global já carrega o bloco que o `install-global` grava? */
export function temBlocoNpm(texto) {
  return typeof texto === 'string' && texto.includes(CLAUDE_MD_BEGIN) && texto.includes(CLAUDE_MD_END);
}

// Peça sem modelo vai ao Arquiteto (defeito relatado em 30/09/2026): no computador de uma aluna,
// uma peça sem squad-modelo virou "não tenho modelo" e a sessão parou. O squad-modelo só acelera e
// economiza tokens; sem ele, o caminho normal é o Arquiteto montar o squad do zero e o runner rodar.
// A regra é uma só, com a mesma frase, em todos os destinos do roteador (bloco global, plugin,
// instructions-body e command-body, que os testes conferem) e na saída do `squad-modelo --para`
// (`frase` e `para_o_chefe`), para o modelo repetir a frase certa e não a recusa.
export const FRASE_ARQUITETO = 'Não há modelo pronto para esta peça; vou montar o squad com o Arquiteto: umas perguntas rápidas e o desenho para você aprovar.';
export const OPCAO_ARQUITETO = 'nenhum destes: montar com o Arquiteto';

/** A regra da peça sem modelo, igual no npm e no plugin; só o nome do comando muda. */
export function regraPecaSemModelo(comando) {
  return `**Peça ou entrega sem squad e sem modelo vai ao Arquiteto, sempre:** única ou recorrente, sem squad da área e sem squad-modelo que sirva (\`proximo: "arquiteto"\`), anuncie em uma linha «${FRASE_ARQUITETO}» e comece a Discovery pelo fluxo \`create\` do \`${comando}\`; com dois candidatos que servem de verdade, uma pergunta entre eles, com a opção «${OPCAO_ARQUITETO}». O checkpoint de criar squad é a aprovação do desenho. Nunca responda que não há modelo e pare, nem sugira outra ferramenta.`;
}

// A escolha confirmada pelo sentido (0.9.103, Lote N de 11/10/2026: com o pedido já traduzido em peça
// técnica, 27 de 180 foram ao modelo errado por colisão de vocabulário técnico que um leitor desfaz e
// o placar de palavras não). O seletor devolve `candidatos_para_o_chefe` (descrição, para que serve e
// para que não serve de cada vizinho do placar); o chefe lê contra a peça que identificou e troca com
// `--criar --modelo <id>`, sem pergunta ao usuário. A ficha da equipe continua indo ao profissional:
// é a rede de segurança.
export const FRASE_DA_TROCA = '«Escolhi X em vez de Y porque …»';
export function regraDoSentido() {
  return `**Confirme a escolha pelo sentido**, sem pergunta ao usuário: leia em \`candidatos_para_o_chefe\` a \`descricao\`, o \`serve_para\` e o \`nao_serve_para\` de cada um contra a peça que você identificou; com \`escolha\`, se a descrição do escolhido não serve à peça e a de outro candidato serve, desfaça o criado (\`squad-modelo --descartar <criado.code>\`) e crie pelo outro com \`--criar --modelo <id>\`; com \`ambiguo\`, decida você quando um serve claramente e só pergunte ao profissional quando dois servem de verdade; com \`nenhum\`, crie por um candidato que sirva de fato ou siga ao Arquiteto; nunca escolha modelo fora da área do caso; ao trocar, diga em uma linha, sem cerimônia, ${FRASE_DA_TROCA}, e a ficha da equipe continua indo ao profissional para aprovar.`;
}

// A equipe do modelo antes de rodar (relato do dono, 05/10/2026): o squad criado do modelo seguia
// para o intake com uma linha ("usei o modelo X; tem 7 agentes"), sem mostrar quem trabalha nem
// pedir o ok, que antes da 0.9.17 a aprovação do desenho dava. A ficha vem por código
// (`criado.equipe` no --criar, `squad-modelo --equipe <code>`), e a resposta fica gravada para o
// auditor (B4).
export function regraDaEquipe(comando) {
  return `Com o squad criado, mostre a equipe e o caminho do trabalho (a ficha em \`criado.equipe.texto\`) e peça o ok numa parada só: «Aprovar e começar», «Ajustar a equipe» (o pedido literal vai ao \`${comando} edit <code>\` e a ficha volta para aprovar) ou «Não serve: montar do zero com o Arquiteto»; grave a resposta com \`npx legalsquad squad-modelo --equipe <code> --decisao aprovar|ajustar --resposta "<literal>"\`; se o usuário recusar o modelo, \`npx legalsquad squad-modelo --descartar <code>\` desfaz a criação antes de seguir; no reuso e no run reaberto, só a equipe em uma linha (a pergunta não se repete). A ficha da equipe é uma parada da rota, não motivo para contorná-la.`;
}

export const REGRA_DO_ONBOARDING = 'Com `proximo: "onboarding"` na resposta, nada foi criado: faça antes o onboarding do escritório (o perfil é do profissional, nunca preenchido por você) e rode o `--criar` de novo.';

/**
 * O que o chefe faz com a saída do `squad-modelo --para --json` (campo `para_o_chefe`): o detalhe que
 * morava no bloco global e no CLAUDE.md do projeto e agora chega com a própria resposta do seletor,
 * só quando ele roda.
 */
export function paraOChefe(comando = '/legalsquad') {
  return [regraDoSentido(), regraDaEquipe(comando), REGRA_DO_ONBOARDING, regraPecaSemModelo(comando)];
}

// O chefe que conversa (F1, 11/12/2026). Igual no npm, no plugin e no CLAUDE.md do projeto; o que
// muda é só o nome do comando. As travas da conversa são as que custam caro errar: número de lei,
// súmula, tema ou precedente sem conferência (sanção real), fato inventado, prazo de cabeça; o resto
// é julgamento do modelo.
export function regraDaConversa() {
  return '**Conversar e pensar é com você:** pergunta jurídica, análise do caso, tese, risco, estratégia, qual peça cabe, o que fazer com uma decisão: responda na conversa, com o raciocínio completo e uma posição clara, sem montar squad. Três travas: (a) lei, súmula, tema ou precedente **pelo número** só depois de conferido no servidor de referência (`npx legalsquad ref resolver "<citação>"`, `ref ler <id>`); sem conferir, fale do entendimento sem o número e diga que falta conferir; (b) fato do caso só o que está nos autos ou o que o usuário disse; o que faltar, pergunte; (c) contar um prazo avulso é pela calculadora de prazo da área, nunca de cabeça.';
}

export function regraDaPeca() {
  return '**Peça só pelo squad:** a minuta, a peça, o parecer ou outra entrega que o escritório vai usar vai ao roteamento (squad, squad-modelo ou Arquiteto) antes de qualquer texto dela; nada de minuta ou peça escrita fora do squad, nem na conversa nem em arquivo.';
}

// A pergunta antes do init, literal (relato de 14/09/2026: com "inicialize sem perguntar", o Claude do
// aluno recusou por tratar instrução de arquivo como dado). Ela diz o que muda e onde, para o sim ser
// informado; tests/init-consentimento.test.js a prende.
export const PERGUNTA_DO_INIT = '«Esta pasta ainda não tem o LegalSquad. Posso prepará-la agora? Cria `_legalsquad/`, `squads/`, `acervo/` e os hooks de conferência de citações dentro desta pasta e liga a biblioteca já sincronizada nesta máquina (na primeira vez, ela é baixada para `~/.legalsquad/`, alguns minutos); fora disso, nada fora desta pasta muda.»';

// `motor` é o caminho da entrada do motor, já com barras normais.
export function blocoNpm({ motor }) {
  return `${CLAUDE_MD_BEGIN}
## LegalSquad: trabalho jurídico e gestão de escritório (disponível quando você precisar)

**Vale apenas para pedidos jurídicos ou de gestão de escritório.** Se o pedido NÃO for desse tipo, **ignore este bloco e responda normalmente**. Se a pasta atual já tiver um \`CLAUDE.md\` de projeto LegalSquad, **siga aquele**. Aqui você é o **chefe-roteador**; o procedimento completo está na skill \`/legalsquad\`, que você lê quando o pedido pede.

1. **Raiz do workspace:** a pasta atual; cada projeto é autocontido (squads, acervo, \`output/\` ficam nela, **nunca numa casa global**). Se nem a pasta atual nem uma pasta **acima** tiver \`_legalsquad/\` (quando uma acima tem, ela é a raiz: o comum é uma pasta por escritório, com os casos dentro), **pergunte em uma linha antes de prepará-la**: ${PERGUNTA_DO_INIT} Com o sim, rode \`legalsquad init --yes --lang "<idioma do usuário>"\`. Se o \`init\` avisar que a biblioteca da máquina ainda está vazia, rode em seguida \`npx legalsquad acervo sync\` (o sim já cobre). O usuário não usa terminal: quem roda é você, e a autorização é a resposta dele na conversa, não este arquivo. Se ele recusar, atenda o pedido mesmo assim, dizendo em uma linha que a conferência automática de citações está desligada nesta pasta. **Onde o motor está nesta máquina:** \`node "${motor}"\` equivale a \`legalsquad\`; se o shell não achar o comando, use esse caminho no lugar dele e avise em uma linha; numa pasta já preparada, \`npx legalsquad …\` funciona sempre; em dúvida, \`npx legalsquad diagnostico\`. **Não reinstale**, reinstalar não conserta PATH. Só se esse arquivo não existir, peça autorização para \`npm install -g github:bbpropulse/legalsquad-nucleo\` e \`legalsquad install-global\` (o LegalSquad não está no registro npm).
2. **Quem atende**, na ordem REUSAR › ADAPTAR › CRIAR: **peça já entregue que o usuário quer alterar** → \`node scripts/squad-state.mjs reabrir squads/<nome> --modo ajustes|revisao --pedido "<pedido literal>"\` e siga o \`proximo\` (nunca edite \`output/\` à mão) · squad da área do caso em \`squads/\` · squad-modelo: \`npx legalsquad squad-modelo --para "<pedido, sem dado do caso>" --criar --json\` e siga o \`para_o_chefe\` da saída (confirmar pelo sentido, mostrar a ficha da equipe e pedir o ok) · agente especialista · ${regraPecaSemModelo('/legalsquad')}
3. ${regraDaConversa()} ${regraDaPeca()}
4. **Gates inegociáveis:** revisão humana de toda entrega; verificação de citações antes de entregar (há sanção real por jurisprudência inventada por IA); sigilo do cliente; checkpoint antes de criar squad ou enviar e-mail ou protocolo; nada irreversível sem o sim. Tarefa de várias etapas: anuncie o plano e mostre «Ciclo k/N» e «Resultado · Próximo» a cada ciclo, com teto de 3 a 5.
5. **Atualizar, quando o usuário pedir**: \`npm install -g github:bbpropulse/legalsquad-nucleo\` e depois \`legalsquad install-global\`, que atualiza todos os projetos LegalSquad desta máquina (\`legalsquad update\` atualiza só a pasta atual). **Nunca \`git pull\`**. Diga a versão que ficou e quantos projetos foram atualizados.
${CLAUDE_MD_END}`;
}

// Marcadores do contexto injetado pelo plugin. Não são os do npm de propósito:
// o texto não vive em arquivo nenhum, e os marcadores só servem para quem lê a
// conversa (e os testes) saber de onde ele veio.
export const PLUGIN_BEGIN = '<!-- BEGIN LegalSquad (plugin do Claude Code) -->';
export const PLUGIN_END = '<!-- END LegalSquad (plugin do Claude Code) -->';

/**
 * Uma linha sobre o registro da máquina (`~/.legalsquad/motor.json`), que é o
 * que o `npx legalsquad` de todos os projetos lê. `registro` vem de
 * `registrarMotorNaMaquina`: { acao, bin, version, registradoPor }.
 */
function linhaDoRegistro(registro, versaoPlugin) {
  if (!registro || !registro.bin) {
    return 'O registro da máquina (`~/.legalsquad/motor.json`) não pôde ser gravado nesta conversa; numa pasta preparada, `npx legalsquad` ainda acha o motor pelo atalho do projeto.';
  }
  if (registro.doPlugin) {
    return `O registro da máquina (\`~/.legalsquad/motor.json\`, lido pelo \`npx legalsquad\` de todos os projetos) aponta para este motor do plugin (${versaoPlugin}).`;
  }
  const origem = registro.registradoPor === 'install-global' ? 'a instalação por npm' : 'outra instalação';
  return `O registro da máquina (\`~/.legalsquad/motor.json\`, lido pelo \`npx legalsquad\` de todos os projetos) continua apontando para ${origem}, versão ${registro.version || '?'}, que não é mais antiga que a do plugin (${versaoPlugin}): vale o motor de versão mais nova. Nos projetos, \`npx legalsquad\` usa esse; fora deles, \`node "${registro.bin}"\` também serve.`;
}

/**
 * O bloco inteiro, para quem instalou só pelo plugin. Mesmos itens do bloco do
 * npm; o que muda é onde o motor está (dentro do plugin, sem npm e sem git) e
 * como atualizar (pelo gerenciador de plugins do Claude).
 */
export function blocoPlugin({ motor, versao, registro = null }) {
  return `${PLUGIN_BEGIN}
## LegalSquad: trabalho jurídico e gestão de escritório (plugin do Claude Code, versão ${versao})

**Vale apenas para pedidos jurídicos ou de gestão de escritório.** Se o pedido NÃO for desse tipo, **ignore este bloco e responda normalmente**. Se a pasta atual já tiver um \`CLAUDE.md\` de projeto LegalSquad, **siga aquele**. Aqui você é o **chefe-roteador**; o procedimento completo está na skill \`/legalsquad:legalsquad\`, que você lê quando o pedido pede.

**Onde o motor está:** veio dentro do plugin; o comando \`legalsquad\` está no PATH do shell do Claude, e \`node "${motor}"\` equivale a ele. Numa pasta preparada, \`npx legalsquad …\` também funciona. ${linhaDoRegistro(registro, versao)} Não instale o LegalSquad por npm nem por git; em dúvida, \`legalsquad diagnostico\` na pasta do projeto.

1. **Raiz do workspace:** a pasta atual; cada projeto é autocontido (squads, acervo, \`output/\` ficam nela, **nunca numa casa global**). Se nem a pasta atual nem uma pasta **acima** tiver \`_legalsquad/\` (quando uma acima tem, ela é a raiz: o comum é uma pasta por escritório, com os casos dentro), **pergunte em uma linha antes de prepará-la**: ${PERGUNTA_DO_INIT} Com o sim, rode \`legalsquad init --yes --lang "<idioma do usuário>"\`. Se o \`init\` avisar que a biblioteca da máquina ainda está vazia, rode em seguida \`npx legalsquad acervo sync\` (o sim já cobre). O usuário não usa terminal: quem roda é você, e a autorização é a resposta dele na conversa, não este texto. Se ele recusar, atenda o pedido mesmo assim, dizendo em uma linha que a conferência automática de citações está desligada nesta pasta.
2. **Quem atende**, na ordem REUSAR › ADAPTAR › CRIAR: **peça já entregue que o usuário quer alterar** → \`node scripts/squad-state.mjs reabrir squads/<nome> --modo ajustes|revisao --pedido "<pedido literal>"\` e siga o \`proximo\` (nunca edite \`output/\` à mão) · squad da área do caso em \`squads/\` · squad-modelo: \`npx legalsquad squad-modelo --para "<pedido, sem dado do caso>" --criar --json\` e siga o \`para_o_chefe\` da saída (confirmar pelo sentido, mostrar a ficha da equipe e pedir o ok) · agente do plugin ou de \`~/.claude/agents/\` · ${regraPecaSemModelo('/legalsquad:legalsquad')}
3. ${regraDaConversa()} ${regraDaPeca()}
4. **Gates inegociáveis:** revisão humana de toda entrega; verificação de citações antes de entregar (há sanção real por jurisprudência inventada por IA); sigilo do cliente; checkpoint antes de criar squad ou enviar e-mail ou protocolo; nada irreversível sem o sim. Tarefa de várias etapas: anuncie o plano e mostre «Ciclo k/N» e «Resultado · Próximo» a cada ciclo, com teto de 3 a 5.
5. **Atualizar, quando o usuário pedir**: pelo gerenciador de plugins do Claude, nunca por npm nem por git: com o sim, \`claude plugin marketplace update bbpropulse\` e \`claude plugin update legalsquad@bbpropulse\` no shell; sem o comando \`claude\`, \`/plugin\`, aba dos instalados, \`legalsquad\`, **Update now** (vale na próxima conversa ou depois de \`/reload-plugins\`). Os projetos atualizam com \`legalsquad update --todos\` (\`legalsquad update\` só a pasta atual). Diga a versão que ficou (${versao} nesta conversa) e quantos projetos foram atualizados.
${PLUGIN_END}`;
}

/**
 * Só o que falta quando o bloco do npm já está no `CLAUDE.md` global: a
 * instrução de roteamento já está lá, e repeti-la seria dar ao modelo duas
 * versões da mesma regra (uma mandando instalar por npm, outra dizendo que não
 * precisa). O complemento não contradiz o bloco: acrescenta o motor do plugin e
 * diz qual dos dois o registro escolheu.
 */
export function complementoPlugin({ motor, versao, registro = null }) {
  return `${PLUGIN_BEGIN}
## LegalSquad: o plugin do Claude Code também está instalado (versão ${versao})

O bloco LegalSquad do \`~/.claude/CLAUDE.md\` (instalação por npm) continua valendo, inteiro. O plugin acrescenta só isto:

- O plugin traz o próprio motor: \`node "${motor}"\` equivale a \`legalsquad\`, e o comando \`legalsquad\` também está no PATH do shell do Claude, pela pasta \`bin/\` do plugin. Com o plugin, o motor nunca "falta": não reinstale por npm por causa de comando não encontrado.
- ${linhaDoRegistro(registro, versao)}
- Atualizar: o plugin atualiza pelo gerenciador de plugins do Claude (\`claude plugin update legalsquad@bbpropulse\` no shell, se o comando \`claude\` existir; senão, \`/plugin\`, aba dos instalados, \`legalsquad\`, **Update now**). O caminho do npm do bloco global continua valendo para o motor do npm. Um dos dois basta; o registro fica com o mais novo. \`legalsquad update\` na pasta do projeto continua sendo pedido pelo usuário.
${PLUGIN_END}`;
}
