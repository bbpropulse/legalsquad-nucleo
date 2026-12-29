// Despachos escritos pelo código, um por papel (fase 2 do plano do motor enxuto, 21/10/2026).
//
// Até a 0.9.108, só o revisor (`despacho_do_revisor`) e o verificador de citações (o pacote do
// 0.9.102) recebiam prompt do código; os outros papéis recebiam o que o chefe improvisava a partir
// de ~57 mil tokens de runner. Foi no improviso que os runs medidos perderam tempo: o leitor de
// autos mandado "confirmar toda folha citada" (51 minutos, 16/10/2026), o revisor mandado conferir
// citação e conta (5 horas, 09/10/2026), o subagente que respondeu na conversa e não gravou o
// artefato (23/09/2026). Aqui cada papel tem o seu texto, montado das mesmas regras que o runner
// dá hoje, com os caminhos já resolvidos por quem chama. O `squad-state proximo` usa estes textos;
// nenhum despacho do caminho principal sai sem eles.
//
// Módulo PURO: sem I/O, sem relógio. Quem chama passa os caminhos (absolutos, com a raiz do
// projeto) e o que leu do disco. O bloco abaixo é copiado VERBATIM para `scripts/squad-state.mjs`
// e `templates/scripts/squad-state.mjs` (guardado por `sync-blocos`).

// >>> despachos:begin
/**
 * A ordem de gravar, literal (runner, "If execution: subagent"). Sem ela, um subagente que traz a
 * regra geral de não criar arquivos de relatório devolve o conteúdo na resposta e não grava nada
 * (medido em 23/09/2026: o leitor do resumo da inicial fez o trabalho inteiro e não gravou).
 */
const DESPACHO_ORDEM_DE_GRAVAR = 'Grave o artefato deste step com a ferramenta Write exatamente neste caminho. Ele é o output obrigatório do step, lido pelos steps seguintes; não é um relatório opcional, e responder só na conversa deixa o step sem saída. Depois de gravar, responda numa linha só: o caminho gravado e o resultado em uma frase; o conteúdo já está no arquivo e não se repete na resposta (medido em 07/11/2026: os relatórios longos de quem já tinha gravado somaram 29% de tudo o que entrou no contexto da sessão).';

/** A frase do nativo read-only: ele não tem escrita, e quem grava o retorno é o runner (ou o hook). */
const DESPACHO_SO_LEITURA = 'Você só lê: devolva o resultado inteiro na sua resposta, no formato do seu agente; quem o grava, como veio, é o runner.';

/** Os papéis que o run despacha e o construtor de cada um (o teste confere que nenhum fica sem). */
const PAPEIS_DESPACHADOS = Object.freeze([
  'leitor', 'nativo', 'descritor', 'sumario', 'pesquisa', 'calculista', 'redator', 'revisor',
  'verificador-citacoes', 'verificador-persuasao', 'conferente', 'avaliador', 'contraditor', 'agente',
]);

/**
 * Os nativos de pesquisa jurídica que vêm dos pacotes de área. As instruções deles (escritas para o
 * acervo local) mandam `search-acervo`, Grep nos `_index.yaml` e leitura de `acervo/_packs/`; desde a
 * 0.9.115 lei e jurisprudência vêm só do servidor de referência, e o despacho do motor diz isso por
 * cima do agente. Nativo de qualquer nome despachado num step de pesquisa recebe o mesmo bloco.
 */
const NATIVOS_DE_PESQUISA = Object.freeze(['acervo-busca', 'lei-e-sumula', 'jurisprudencia-stj-stf', 'ementario', 'tese-repetitiva']);

/**
 * O bloco de lei e jurisprudência de todo despacho de pesquisa (agente do step, nativo, persona
 * compilada): o servidor de referência como caminho único, dito como regra do motor que prevalece
 * sobre a do agente e a do pacote. Desligado o servidor (escolha explícita do projeto), a fonte
 * oficial na web, por código; nunca o acervo local.
 */
function despachoDaPesquisaJuridica({ ligado = true, fontes = '<pasta do run>/fontes' } = {}) {
  // 0.9.157: o Planalto também. Modelos e squads do Arquiteto mandavam "abrir no Planalto" o texto de lei
  // que o servidor já guarda conferido; a regra do despacho prevalece sobre o agente e o step.
  const prevalece = 'Regra do motor para lei e jurisprudência, que prevalece sobre o que o seu agente, as skills ou o pacote da área digam de acervo local (`search-acervo`, `_index.yaml`, `acervo/_packs/`, Grep em `acervo/`) ou de abrir a lei no Planalto: esses caminhos não servem a lei nem a jurisprudência neste run. Lei federal também vem do servidor de referência (`ref resolver "Lei 8.078/1990, art. 14"`), com o selo e a data da conferência no Planalto; o Planalto só entra, por código, para o dispositivo que o servidor não resolver.';
  const fonteOficial = `Inteiro teor e o que o servidor não resolve, só por código, com a cópia na pasta do run: \`node scripts/fonte-oficial.mjs --stj "<citação>" --out ${fontes}\` (ou \`--fontes <tabela.json ou URL> --out ${fontes}\`), nunca em /tmp; WebSearch e navegador nunca para jurisprudência; captcha ou login é \`acesso_falhou\`, marque \`[TEMA A CONFERIR]\` e siga. A linha de cada acórdão do STJ no \`${fontes}/INDEX.jsonl\` já traz \`metadados\` (relator, relator para o acórdão, órgão julgador, data do julgamento, ementa e se o documento menciona embargos de declaração): leia-os de lá, sem escrever script para procurar no .txt.`;
  if (!ligado) {
    return [
      `${prevalece} O servidor de referência está DESLIGADO neste projeto (LEGALSQUAD_SERVIDOR_REF=0 ou "servidor_referencia": false): \`npx legalsquad ref\` não responde, e lei, súmula, tema e precedente se acham e se conferem na fonte oficial na web.`,
      fonteOficial,
      'Registre na pesquisa a citação como a peça vai escrevê-la e a URL oficial que a sustenta; sem fonte oficial aberta, `[NÃO VERIFICADO]`.',
    ];
  }
  return [
    `${prevalece} Lei, súmula, tema, tese, OJ e precedente vêm só do servidor de referência (índice desta máquina e texto conferido no servidor): \`npx legalsquad ref mapa <área do caso>\` uma vez no início (siglas dos diplomas, súmulas e temas da área, convenção de ids); \`npx legalsquad ref buscar "<tema jurídico>" --area <área> [--tribunal <sigla>]\` para achar lei e jurisprudência (uma linha por id), ou \`npx legalsquad ref jurisprudencia "<tema>"\` só para jurisprudência; \`npx legalsquad ref resolver "<citação>"\` para o id, a situação, o selo, a vigência e o alerta de controle concentrado; \`npx legalsquad ref ler <id>\` para o texto conferido pelo sha256 (o artigo é \`<id>#art-N\`, com parágrafos e incisos). Os julgados dos informativos recentes do STF, STJ e TST têm o acórdão inteiro (id \`<tribunal>:acordao:...\`; a busca o aponta como "inteiro teor do acórdão" ao lado do item do informativo): \`ref ler <id>\` mostra a ementa, o dispositivo e o mapa das peças, e \`ref ler <id>#relatorio\` ou \`<id>#voto-1\` lê o relatório e cada voto; use-os para a tese, a razão de decidir e o argumento do relator, e cite pelo acórdão. Para cada precedente que a peça vai usar como fundamento, leia a razão de decidir no próprio acórdão, nunca só a ementa ou o digesto: \`npx legalsquad ref trecho <id do acórdão ou fontes/<arquivo>.txt do inteiro teor> --termos "<3 a 6 palavras do tema, separadas por vírgula>"\` devolve, por código, os trechos que tratam do tema com a peça de onde vêm (voto, voto-vista, ementa, relatório); transcreva na pesquisa o trecho do voto condutor que sustenta o uso, literal e entre aspas, com a peça e o precedente, e diga se o voto foi vencido. O relatório narra o que as partes alegaram: não é razão de decidir. Precedente usado sem trecho lido vai marcado \`[RAZÃO NÃO LIDA]\`. Busque pelo tema jurídico, nunca com nome de parte nem dado do caso.`,
    'Registre na pesquisa, por citação: como a peça vai escrevê-la, o id do `ref`, o selo, a vigência e a `url_oficial`. Selo `conferido` está conferido na fonte; `coleta`, `divergente` ou ausente é pista, e a citação vai marcada para a fonte oficial. O que o `ref` não acha não se completa de memória nem pelo acervo local: fonte oficial ou `[TEMA A CONFERIR]`.',
    fonteOficial,
    '`npx legalsquad search-acervo` fica só para o material do próprio escritório que não é lei nem jurisprudência (doutrina, modelos e notas em `acervo/`, fora de `acervo/_packs/`).',
  ];
}

/**
 * O step que trata de lei ou jurisprudência sem se chamar "pesquisa" (0.9.151): "Acervo e base legal",
 * "Temas que governam", o leitor-acervo da fase zero. Medido em 25/11/2026: 13 squads-modelo pesquisam
 * nesse step, que saía sem a regra do servidor de referência, e o agente dele fala em acervo local.
 */
const STEP_DE_DIREITO = /pesquis|acervo|base[ -]legal|jurisprud|legislac|precedent|\btemas?\b|sumula|fundamentac/;
function stepTrataDeDireito(p = {}) {
  const t = String(`${p.id || ''} ${p.nome || ''} ${p.agente || ''}`).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[-_]+/g, ' ');
  return STEP_DE_DIREITO.test(t);
}
/** A linha curta de todo despacho de agente que não leva o bloco inteiro: lei e jurisprudência nunca do acervo local. */
const DESPACHO_LEI_E_JURIS = 'Lei e jurisprudência só pela pesquisa jurídica deste run ou pelo servidor de referência (`npx legalsquad ref buscar`, `ref resolver`, `ref ler`), nunca de memória nem do acervo local (`search-acervo`, `_index.yaml`, `acervo/_packs/`, Grep em `acervo/`), mesmo que o seu agente, as skills ou o pacote da área digam o contrário; lei federal também vem do servidor (o Planalto só por código, para o dispositivo que o servidor não resolver); o que nenhum dos dois traz vai marcado `[TEMA A CONFERIR]`.';

const despachoLinhas = (itens) => itens.filter(Boolean).join('\n');
const despachoLista = (titulo, itens) => (itens && itens.length ? `${titulo}\n${itens.map((i) => `- ${i}`).join('\n')}` : '');

/** A persona em uma linha, do `squad-party.csv` e do frontmatter do agente. */
function despachoPersona({ nome, titulo, papelResumo } = {}) {
  const quem = [nome, titulo ? `(${titulo})` : null].filter(Boolean).join(' ');
  return quem ? `Você é ${quem}${papelResumo ? `: ${papelResumo}` : ''}.` : '';
}

/**
 * O bloco "leia antes de trabalhar": a definição completa do agente (o `.agent.md`), a
 * best-practice de formato, as skills aprovadas pelo resolvedor, o step e as tarefas, na ordem de
 * composição do runner (agente, formato, skills). Caminhos absolutos: o subagente lê pela raiz do
 * projeto, mesmo com a sessão aberta em outra pasta (m2b a m7 da 0.9.81, o avaliador sem o caminho
 * absoluto varria o disco).
 */
function despachoLeituras({ agente, formato, skills = [], passo, tarefas = [], empresa, memoria } = {}) {
  const itens = [];
  if (agente) itens.push(`Persona, princípios e método (a sua definição completa): ${agente}`);
  if (formato) itens.push(`Formato do step (best-practice): ${formato}`);
  for (const s of skills) itens.push(`Skill aprovada no run: ${s}`);
  if (passo) itens.push(`O step, com o processo, as condições de veto e os critérios de qualidade: ${passo}`);
  tarefas.forEach((t, i) => itens.push(`Tarefa ${i + 1} de ${tarefas.length} (em sequência; a saída de uma é a entrada da seguinte): ${t}`));
  if (empresa) itens.push(`Contexto do escritório: ${empresa}`);
  if (memoria) itens.push(`Memória do squad: ${memoria}`);
  return itens.length ? despachoLista('Leia antes de trabalhar, à letra e nesta ordem:', itens) : '';
}

/** O fecho de todo despacho que grava: o caminho, a ordem literal e o veto. */
function despachoSaida(saidas = [], { veto = true } = {}) {
  const lista = saidas.filter(Boolean);
  if (!lista.length) return '';
  const caminho = lista.length === 1 ? `Saída (caminho resolvido pelo código; use este, nunca o caminho cru do step): ${lista[0]}` : despachoLista('Saídas (caminhos resolvidos pelo código; use estes, nunca os caminhos crus do step):', lista);
  return despachoLinhas([caminho, DESPACHO_ORDEM_DE_GRAVAR, veto ? 'Antes de terminar, confira as condições de veto do step contra o que gravou.' : null]);
}

/**
 * O despacho de um agente do squad (`general-purpose`, com o `.agent.md` no prompt): leitor da fase
 * zero, pesquisa, calculista, redator despachado, conferente e qualquer outro step de agente. As
 * partes específicas do papel vêm em `extras` (o escopo da leitura, a regra do dado público, o
 * contrato de redação), e o modo de correção em `fixes`/`ajustes`.
 */
function despachoDoAgenteDoSquad({
  papel = 'agente', code, run, stepId, stepNome, persona = {}, leituras = {}, entrada = null, outrasEntradas = [],
  saidas = [], extras = [], fixes = [], ajustes = [], minutaAnterior = null, marca = null, nativos = [],
} = {}) {
  const cabeca = despachoLinhas([
    marca,
    despachoPersona(persona),
    `Papel neste run: ${papel}, no step ${stepId}${stepNome ? ` (${stepNome})` : ''} do squad ${code}, run ${run}. O despacho é do código; o step e o seu agente dizem como fazer.`,
  ]);
  const correcao = fixes.length
    ? despachoLinhas([
      `Modo correção: aplique só estas correções, na ordem de gravidade, sobre a versão anterior${minutaAnterior ? ` (${minutaAnterior})` : ''}, sem reescrever o resto; grave a versão seguinte no caminho de saída abaixo. Cada correção se aplica REESCREVENDO a frase que ela aponta (ou tirando o que não se sustenta), nunca acrescentando à peça uma explicação sobre o julgado, a fonte, o prazo ou o gate: o que for explicação ao profissional vai à nota ao revisor. Medido em 07/11/2026: a ressalva do verificador ("a tese central do REsp é outra; o apoio vem da fundamentação") foi colada no corpo dos memoriais.`,
      ...fixes.map((f) => `- ${f}`),
    ])
    : ajustes.length
      ? despachoLinhas([
        `Modo ajustes: aplique só estes ajustes de forma sobre ${minutaAnterior || 'a versão anterior'}, sem tocar em citação, tese ou pedido; grave a versão seguinte no caminho de saída abaixo:`,
        ...ajustes.map((f) => `- ${f}`),
      ])
      : '';
  const temRegraDeDireito = extras.some((x) => /^Regra do motor para lei e jurisprudência/.test(String(x || '')));
  const nativosLinha = nativos.length ? `Retornos dos subagentes nativos deste step (já despachados pelo runner; use-os como entrada, sem refazer a leitura, e feche o artefato com a linha \`Nativos despachados: ${nativos.map((n) => n.nome).join(', ')}\`, citando cada arquivo): ${nativos.map((n) => `${n.nome} em ${n.saida}`).join('; ')}.` : '';
  return [
    cabeca,
    despachoLeituras(leituras),
    entrada ? `Entrada (caminho resolvido pelo código; leia este, não o do step): ${entrada}` : '',
    despachoLista('Também na entrada:', outrasEntradas),
    nativosLinha,
    ...extras,
    temRegraDeDireito ? '' : DESPACHO_LEI_E_JURIS,
    correcao,
    despachoSaida(saidas),
  ].filter(Boolean).join('\n\n');
}

/**
 * O despacho do subagente nativo que o step declara (`resumo-processo`, `jurisprudencia-stj-stf`,
 * `contraditor` no pré-mortem...): vai pelo nome, antes dos agentes do squad, e o retorno dele é
 * entrada do agente do step. Quem tem escrita grava no `_tmp/` do run; o read-only devolve na
 * resposta e o runner grava como veio.
 */
function despachoDoNativo({ nome, code, run, stepId, stepNome, passo, entrada = null, outrasEntradas = [], saida, escreve = true, extras = [] } = {}) {
  return [
    `Você é o subagente nativo \`${nome}\`, despachado pelo runner no step ${stepId}${stepNome ? ` (${stepNome})` : ''} do squad ${code}, run ${run}. O seu retorno é entrada do agente deste step, que o confere e usa, sem refazer a leitura.`,
    passo ? `O que o step pede (leia a parte que cita \`${nome}\`, à letra): ${passo}` : '',
    entrada ? `Entrada (caminho resolvido pelo código): ${entrada}` : '',
    despachoLista('Também na entrada:', outrasEntradas),
    ...extras,
    escreve ? despachoSaida([saida], { veto: false }) : `${DESPACHO_SO_LEITURA} Destino do retorno: ${saida}.`,
  ].filter(Boolean).join('\n\n');
}

/**
 * O especialista despachado NO LUGAR do agente do step (0.9.136): o step que declara um único nativo
 * não despacha mais o nativo e depois o agente do squad para reler o retorno e gravar o artefato. O
 * nativo faz o step inteiro, com o `.agent.md` do squad como brief (o que procurar, o formato do
 * artefato, os critérios) e grava, ele mesmo, o artefato do step. Medido no run de 18/11/2026
 * (alegações finais cíveis): cada step da fase zero e a pesquisa rodavam duas vezes, 13 despachos para
 * 6 tarefas, e o agente do squad levava quase o mesmo tempo que o especialista (resumo dos autos 4,0
 * min no nativo e 3,4 min no agente) só para reformatar. O read-only (contraditor, acervo-busca)
 * devolve o artefato pronto na resposta, e o runner o grava como veio.
 */
function despachoDoNativoNoLugarDoAgente({
  nome, papel = 'agente', code, run, stepId, stepNome, persona = {}, leituras = {}, entrada = null, outrasEntradas = [],
  saida, escreve = true, extras = [],
} = {}) {
  const { agente, ...resto } = leituras || {};
  const quem = despachoPersona(persona);
  const linhaFinal = `Nativos despachados: ${nome} (no lugar do agente do step)`;
  return [
    `Você é o subagente nativo \`${nome}\`, despachado pelo runner no lugar do agente do step ${stepId}${stepNome ? ` (${stepNome})` : ''} do squad ${code}, run ${run}, como ${papel}. O step inteiro é seu: não há outro agente depois de você para reler o seu trabalho e gravar o artefato.`,
    agente ? `O papel que o squad desenhou para este step${quem ? ` (${quem.replace(/^Você é /, '').replace(/\.$/, '')})` : ''}: ${agente}. Leia-o como o brief do step (o que procurar, o formato do artefato e os critérios); o método é o seu.` : '',
    despachoLeituras(resto),
    entrada ? `Entrada (caminho resolvido pelo código; leia este, não o do step): ${entrada}` : '',
    despachoLista('Também na entrada:', outrasEntradas),
    ...extras,
    `O artefato segue o formato que o step pede e fecha com a linha \`${linhaFinal}\`.`,
    escreve ? despachoSaida([saida]) : `${DESPACHO_SO_LEITURA} Devolva o artefato do step, pronto e no formato dele, já com a linha final. Destino do retorno: ${saida}.`,
  ].filter(Boolean).join('\n\n');
}

/**
 * O descritor de imagens dos autos (o especialista `resumo-processo`, um por lote): o contrato
 * orientado a prova do runner ("Imagens dos autos, descritas antes dos leitores"). O lote K é fatia
 * fixa da lista; dois descritores nunca pegam a mesma imagem.
 */
function despachoDoDescritor({ code, run, parte, comandoDoLote } = {}) {
  return [
    `Você descreve como prova as imagens do lote ${parte} dos autos do squad ${code} (run ${run}): descritor de imagens, antes dos leitores da fase zero.`,
    `1. Rode \`${comandoDoLote}\`: é a lista do seu lote, com \`abrir\` (ou \`imagem\`), \`documento_md\`, \`legenda\`, \`exif\`, \`descricao\`, \`cabecalho_obrigatorio\`, \`campos_obrigatorios\`, \`ancora\` e \`contexto_da_avulsa\`. Os caminhos são relativos à pasta \`autos\` do JSON.`,
    '2. Para cada item: abra a imagem (`abrir`, quando houver, senão `imagem`), leia a folha no `documento_md` (o texto ao redor e a `legenda`) e grave a descrição no caminho `descricao`, abrindo com a linha `cabecalho_obrigatorio`, literal, e com os campos de `campos_obrigatorios`, nesta ordem: Tipo (foto, print de conversa, planta, tabela manuscrita, formulário, outro); Contexto no documento (abre com a âncora citável que `ancora` pede, "fls. N, Fotografia K", com o rótulo que o documento dá à imagem; na imagem avulsa, o que `contexto_da_avulsa` pede, com a fonte da atribuição, ou "local não atribuído em documento"; do relato vêm só o lugar e o objeto); Elementos de prova (o estado do que aparece, danos e extensão, marcas, objetos e posição, medidas ou escala visíveis; descreve, não conclui causa); Data e hora (visível na imagem, ou do `exif`, dizendo a origem: a do EXIF é "data de captura nos metadados do arquivo"; sem as duas, "não visível"); Texto legível (transcrito entre aspas, nada inferido); Incerto; O que não se vê. Campo sem conteúdo leva "nada visível", nunca some.',
    '3. Sem nome de pessoa fora do que estiver escrito na imagem, sem rosto descrito, sem placa nem documento pessoal transcrito ("[placa não transcrita]"), sem coordenada de GPS.',
    '4. Não integre nem marque o sumário: quem integra é o runner, depois de todos os lotes.',
    'Cada descrição é um arquivo de saída obrigatório: grave com a ferramenta Write exatamente no caminho `descricao` de cada item (relativo à pasta `autos` do JSON); responder só na conversa deixa a imagem sem descrição.',
  ].join('\n\n');
}

/**
 * O sumário do caso (uma vez por autos, não por run), pelo especialista `resumo-processo`: o
 * contrato do runner ("Sumário do caso"). `modo: 'imagens'` só acrescenta as imagens novas à seção
 * Imagens relevantes de um sumário em dia.
 */
function despachoDoSumario({ code, run, autos, sumario, comandoDaFolha, semProcesso = false, modo = 'completo' } = {}) {
  const ancora = semProcesso ? 'cada linha com `Doc. NN, p. N` no lugar da folha (sem processo, o sumário é dos documentos do cliente: Identificação do ato e de quem o recebe)' : 'toda linha de fato com a folha (`fls. N`)';
  if (modo === 'imagens') {
    return [
      `Você atualiza o sumário do caso do squad ${code} (run ${run}): só acrescente à seção **Imagens relevantes** de ${sumario} as imagens descritas depois da última marcação (cada imagem que importa à controvérsia, com a folha e o número da figura, o que mostra em uma linha e o caminho da descrição). O resto do sumário fica como está.`,
      `Os autos estão em ${autos}; as descrições, em \`_sumario/imagens/\` dessa pasta, e a folha se abre com \`${comandoDaFolha}\`.`,
      despachoSaida([sumario], { veto: false }),
    ].join('\n\n');
  }
  return [
    `Você escreve o sumário do caso do squad ${code} (run ${run}), uma vez por autos: o mapa que os leitores da fase zero usam, nunca fonte de citação.`,
    `Os autos estão em ${autos}: o índice \`_index.yaml\` e o \`documento.md\` de cada documento (em \`_md/<slug>/\`), já com os blocos das imagens descritas. Abra só a folha que precisar com \`${comandoDaFolha}\`, nunca o documento inteiro de uma vez quando a folha basta.`,
    `Contrato: ${sumario} com as seções **Identificação** (juízo, classe, número), **Partes e polos**, **Cronologia** (uma linha por ato, com \`fls. N\`), **Documentos por folha** (o que cada um é e o que prova), **Decisões** (o que cada uma decidiu, com folha), **Imagens relevantes** (cada imagem que importa à controvérsia, com a folha e o número da figura, o que mostra em uma linha e o caminho da descrição; obrigatória quando há imagem descrita) e **Pendências** (o que não foi lido, faixas sem texto, o que depende de conferência); ${ancora}; sem CPF, CNPJ, RG, e-mail ou telefone; nada além do que está nos autos.`,
    'Não marque o sumário: quem marca é o runner, com o hash do índice que ele leu antes de despachar.',
    despachoSaida([sumario], { veto: false }),
  ].join('\n\n');
}

/** O título do bloco que fecha o despacho do verificador de citações; o que o runner acrescenta entra antes dele. */
const DESPACHO_FORMATO_DO_VERIFICADOR = 'Formato do retorno, lido por código';

/**
 * O fecho do despacho do verificador: o formato que o hook `retorno-subagente` confere, por último, onde o
 * modelo lê por último. Medido numa bancada de 12/12/2026: com "a tabela de sempre" no fecho, o hook
 * recusou 5 retornos, 4 com o veredito em prosa ("não aprovado", sem a linha APROVADO ou REPROVADO) e 1
 * com a VERIFICADA cuja fonte era "a mesma cópia do run (acima)"; cada recusa gastou um despacho.
 */
const DESPACHO_FORMATO_DO_RETORNO_DO_VERIFICADOR = [
  `${DESPACHO_FORMATO_DO_VERIFICADOR} (fora dele, o hook devolve o retorno e o run gasta outro despacho):`,
  '- uma linha por citação na tabela, com o veredito na coluna Veredito: VERIFICADA, DIVERGENTE, NÃO ENCONTRADA, CANCELADA ou acesso_falhou;',
  '- toda linha VERIFICADA traz, na própria célula Fonte conferida, a URL https da fonte (a do item do pacote ou a `url` da linha do INDEX.jsonl), repetida em cada linha: "idem", "a mesma de cima" ou só o caminho da cópia do run não valem, e VERIFICADA sem URL https é recusada;',
  '- a última linha do retorno, fora de qualquer tabela, é exatamente `Veredito geral: APROVADO` (todas as linhas VERIFICADA) ou `Veredito geral: REPROVADO` (qualquer outra), com a palavra em maiúsculas; "não aprovado" em prosa não é essa linha.',
  'Exemplo do formato (os valores são os do seu lote):',
  '```',
  '| Citação (como está na peça) | Veredito | Fonte conferida (source_url) | Consultada em | Trecho que sustenta | Observação/correção |',
  '|---|---|---|---|---|---|',
  '| Súmula N/STJ (linha 10) | VERIFICADA | https://<url oficial do item> | (hora do registro) | "<frase literal da fonte>" | sha256_texto <do pacote> |',
  '| Tema N/STJ (linha 12) | VERIFICADA | https://<url oficial do item> | (hora do registro) | "<frase literal da fonte>" | sha256_texto <do pacote> |',
  '| Tema N da TNU (linha 14) | acesso_falhou | https://<url tentada> (HTTP 404) | (hora do registro) | não há | navegar: <o que achar> a partir de <página oficial> |',
  '',
  'Contagem: 2 verificadas, 0 divergentes, 0 não encontradas, 0 canceladas, 1 acesso_falhou.',
  'Veredito geral: REPROVADO',
  '```',
].join('\n');

/**
 * O despacho com um texto do runner (o aviso da vaga do run, 0.9.141) acrescentado: antes do formato do
 * retorno, quando o despacho o tem, para o formato continuar sendo a última coisa que o modelo lê; no
 * fim, nos outros despachos.
 */
function anexarAntesDoFormato(prompt, texto) {
  const i = String(prompt).lastIndexOf(`\n\n${DESPACHO_FORMATO_DO_VERIFICADOR}`);
  return i < 0 ? `${prompt}\n\n${texto}` : `${prompt.slice(0, i)}\n\n${texto}${prompt.slice(i)}`;
}

/**
 * O verificador de citações (`verificador-citacoes`, read-only), com o pacote do 0.9.102 quando há
 * cópia baixada no run. Uma voz por lote; no gate final, as pendentes de consenso vão com a
 * `source_url` registrada, para reabrir a fonte e transcrever o trecho.
 */
function despachoDoVerificadorDeCitacoes({
  code, run, minuta, pesquisa, indiceDeFontes, pacote = null, pacoteConsenso = null, orcamento = null, pendentes = [], consenso = [],
  lote = null, lotes = null, final = false,
} = {}) {
  // Enumeração ("Súmulas 43 e 362/STJ") vira uma pendente por número, com o mesmo trecho bruto: o item
  // vai pelo nome de cada uma ("Súmula 43/STJ"), para o verificador registrar cada número na sua linha.
  // Medido num run de alegações finais cíveis (0.9.137, 19/11/2026): o despacho listava o trecho duas vezes,
  // o verificador copiava as duas súmulas no título, o cartório recusava (uma fonte não atesta duas), e o laço
  // não saía.
  const brutosRepetidos = new Set((pendentes || []).map((p) => `${p.bruto}|${p.linha}`).filter((k, i, a) => a.indexOf(k) !== i));
  const nomeDoItem = (p) => {
    if (brutosRepetidos.has(`${p.bruto}|${p.linha}`) && /^s[uú]mula/i.test(String(p.classe || '')) && p.numero) {
      const sv = /vinculante/i.test(String(p.bruto)) ? ' Vinculante' : '';
      const orgao = String(p.orgao || (String(p.bruto).match(/\b(STF|STJ|TST|TSE|STM|TNU)\b/i) || [])[1] || '').toUpperCase();
      return `Súmula${sv} ${p.numero}${orgao ? `/${orgao}` : ''}`;
    }
    if (brutosRepetidos.has(`${p.bruto}|${p.linha}`) && /^tema/i.test(String(p.classe || '')) && p.numero) {
      const orgao = String(p.orgao || (String(p.bruto).match(/\b(STF|STJ|TST)\b/i) || [])[1] || '').toUpperCase();
      return `Tema ${p.numero}${orgao ? `/${orgao}` : ''}`;
    }
    return p.bruto || p.title;
  };
  const itens = (lista) => lista.map((p) => `${nomeDoItem(p)}${p.linha ? ` (linha ${p.linha})` : ''}${p.source_url ? ` · fonte registrada: ${p.source_url}` : ''}${p.diploma_de ? ` · diploma pelo contexto: ${p.diploma_de}` : ''}`);
  return [
    `Verificador de citações do run ${run} (squad ${code}), ${final ? 'gate final' : 'rodada desta versão da minuta'}${lote ? `, lote ${lote} de ${lotes}` : ''}. Você só lê e julga; não edita a minuta.`,
    despachoLista('Leia:', [`a minuta: ${minuta}`, pesquisa ? `a pesquisa jurídica (a fonte de citação autorizada): ${pesquisa}` : null, indiceDeFontes ? `as fontes oficiais baixadas por código neste run: ${indiceDeFontes}` : null].filter(Boolean)),
    pacote
      ? `Pacote do verificador (escrito pelo código): ${pacote}. Julgue \`conferido-servidor\` só pela fidelidade ao texto oficial do item, sem busca; \`servidor-a-conferir\` pelo texto do servidor de referência que vem no item (existência, vigência e fidelidade, com o selo, a vigência e a URL oficial dele), abrindo a URL oficial só quando o selo é \`divergente\` ou o aviso pede; \`achado\` e \`achado-revogado\` pelo trecho recortado, sem busca, e confira a PRECISÃO pelo \`artigo_inteiro\`, também sem busca (o conteúdo que a frase atribui ao dispositivo citado está nele ou em outro do mesmo artigo? se em outro, ressalva de fidelidade nomeando o dispositivo certo; a lista ou os requisitos cumulativos que a minuta enumera omitem item?). Busque só nas \`com_busca\` (\`fonte-sem-dispositivo\`, \`sem-fonte\`, \`ambiguo\`, \`precedente\` e o \`servidor-a-conferir\` de selo divergente), na fonte oficial, até ${orcamento || 'o orçamento do pacote'} buscas.`
      : '',
    despachoLista(lote ? 'Confira só os itens do seu lote:' : 'Confira só estas citações (as pendentes do cartório nesta versão):', itens(pendentes)),
    brutosRepetidos.size ? 'Súmula ou Tema que a peça enumera num trecho só ("Súmulas 43 e 362/STJ") vem acima um por item: registre cada número na sua linha da tabela, com o título só dele ("Súmula 43/STJ") e a sua fonte; nunca dois números no mesmo título, que o cartório recusa.' : '',
    pacoteConsenso ? `Pacote do consenso (escrito pelo código): ${pacoteConsenso}. Para cada citação ele traz a frase da peça e o texto oficial que o servidor de referência devolveu nesta final, conferido pelo hash: confira a fidelidade por esse texto, sem busca, e devolva VERIFICADA com o trecho literal e o sha256 dele. Só abra a cópia do run ou a fonte oficial no item que vier sem texto do servidor.` : '',
    despachoLista('Pendentes de consenso no gate final: reabra a fonte registrada de cada uma e transcreva o trecho que a sustenta (a confirmação nova precisa de evidência):', itens(consenso)),
    'A ordem é: o texto do servidor de referência que vem no pacote, a cópia oficial do run no `fontes/INDEX.jsonl`, e só então a fonte oficial na web (host oficial). O acervo local (`acervo/`, `acervo/_packs/`) não é fonte de lei nem de jurisprudência: não o abra nem o use em veredito. Divergência de tese não se marca sem procurar os embargos de declaração no mesmo registro.',
    'Não escreva consulted_at: o runner grava a hora do registro.',
    'Devolva a tabela de sempre, uma linha por citação: VERIFICADA / DIVERGENTE / NÃO ENCONTRADA / CANCELADA / acesso_falhou, com a `source_url` oficial e o trecho literal que sustenta, e o `sha256_texto` do pacote ou da cópia do run.',
    DESPACHO_FORMATO_DO_RETORNO_DO_VERIFICADOR,
  ].filter(Boolean).join('\n\n');
}

/**
 * O verificador de persuasão (Gate de Sobrevivência ao Resumo, 4.6): minuta, pesquisa e linha de
 * ataque lida do foco por código, nunca de memória. Reconferência: um verificador, com o relatório
 * anterior.
 */
/**
 * As dez linhas do resumo de triagem, escolhidas pelo código pela regra do passo 1 do
 * verificador-persuasao: títulos, a primeira frase de cada bloco (parágrafo ou item de lista) e as
 * frases que carregam número (Tema, súmula, artigo, valor, data), na ordem da peça, sem endereçamento,
 * qualificação, fecho nem nota ao revisor. Medido em 07/11/2026 (memoriais cíveis): o verificador
 * mudou a contagem entre a v3 e a v4 ("uma frase por linha" × "um bullet por linha"), e o mesmo texto
 * passou a reprovar; com as linhas fixadas aqui, a mesma frente dá sempre o mesmo resumo.
 */
function dezLinhasDaTriagem(texto, { limite = 10 } = {}) {
  let t = String(texto || '').replace(/^---\n[\s\S]*?\n---\n/, '');
  // A nota ao revisor não é da peça: o bloco marcado sai inteiro (antes só as marcas saíam e o
  // conteúdo entrava no resumo), e também a seção que começa no título "Nota ao revisor".
  t = t.replace(/<!--\s*nota-ao-revisor:inicio\s*-->[\s\S]*?<!--\s*nota-ao-revisor:fim\s*-->/g, '');
  t = t.replace(/^#{1,6}\s*(?:\*\*)?nota ao revisor\b[\s\S]*$/im, '');
  t = t.replace(/<!--[\s\S]*?-->/g, '');
  t = t.replace(/```nota-ao-revisor[\s\S]*?```/g, '');
  const linhas = t.split('\n');
  const blocos = [];
  let atual = null;
  const fechar = () => { if (atual && atual.texto.trim()) blocos.push(atual); atual = null; };
  for (const bruta of linhas) {
    const l = bruta.trim();
    if (!l) { fechar(); continue; }
    if (/^#{1,6}\s/.test(l)) { fechar(); blocos.push({ titulo: true, texto: l.replace(/^#{1,6}\s+/, '') }); continue; }
    // Linha inteira em negrito, curta, é título ("**I. SÍNTESE**"); antes virava só "I.".
    if (/^\*\*[^*]{1,120}\*\*:?$/.test(l)) { fechar(); blocos.push({ titulo: true, texto: l.replace(/^\*\*|\*\*:?$/g, '') }); continue; }
    if (/^(?:[-*+]|\d+[.)])\s+/.test(l)) { fechar(); atual = { texto: l.replace(/^(?:[-*+]|\d+[.)])\s+/, '') }; continue; }
    if (/^\|/.test(l)) { fechar(); continue; }
    atual = atual ? { texto: `${atual.texto} ${l}` } : { texto: l };
  }
  fechar();
  const ENDERECO = /^(?:\*\*)?(?:(?:a[oà]s?|ao\(à\))\s+)?(?:excelent[íi]ssim|egr[ée]gi|colend|ilustr[íi]ssim|meritíssim|ju[íi]zo\s+d)/i;
  const QUALIFICACAO = /\b(?:inscrit[oa]s? no (?:cpf|cnpj)|portador[a]? d[oa] rg|por (?:seus?|sua) advogad|vem,? respeitosamente|vêm,? respeitosamente|nos autos d[oa]|j[áa] qualificad[oa]s?|devidamente qualificad[oa]s?|cnpj|cpf)\b/i;
  // A linha do número do processo no cabeçalho ("Processo nº ...", "Ação penal nº ...", "Processo: a distribuir").
  const PROCESSO = /^(?:\*\*)?(?:processo|autos|a[çc][ãa]o(?:\s+penal)?|recurso|inqu[ée]rito|execu[çc][ãa]o)\b[^.]{0,30}?(?:n[º°o.]|:)/i;
  // O fecho de local e data é "Cidade, <data>" (ou o marcador): o parágrafo que só começa pelo nome de
  // uma cidade ("Recife é o foro competente") é da peça.
  const FECHO = /^(?:\*\*)?(?:nestes termos|termos em que|pede(?:m)? deferimento|n\. termos|local e data|oab\/|advogad[oa]\b|\[local|[A-ZÀ-Ú][\p{L}]+(?:\s+(?:d[aeo]s?\s+)?[A-ZÀ-Ú][\p{L}]+){0,3}(?:\/[A-Z]{2})?,\s*(?:\d|\[|em\s+\d|aos\s))/iu;
  const NUMERO = /\b(?:tema|s[úu]mula|arts?\.|artigo|r\$|lei|resp|are?sp|fls?\.)\s*\d|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/i;
  // Frase: até ponto, interrogação ou exclamação seguido de maiúscula; abreviatura ("art.", "fls.",
  // "Min.", "Rel.", "n.") não fecha frase, e ponto e vírgula também não.
  const ABREV = /(?:^|\s|\()(?:arts?|fls?|min|rel|des|dr|dra|sr|sra|pp?|inc|al|cf|v|vs|n|nº|ltda|s\.a|cia|ex|exa|exmo|exma)\.$/i;
  const frases = (x) => {
    const limpo = x.replace(/\*\*/g, '');
    const out = [];
    let ini = 0;
    for (const m of limpo.matchAll(/[.!?]\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ(“"])/g)) {
      const ate = m.index + 1;
      if (ABREV.test(limpo.slice(Math.max(0, ate - 8), ate))) continue;
      out.push(limpo.slice(ini, ate).trim());
      ini = m.index + m[0].length;
    }
    out.push(limpo.slice(ini).trim());
    return out.filter(Boolean);
  };
  const saida = [];
  let comecou = false;
  // O título da peça antes do endereçamento não abre o corpo (medição V2, 20/12/2026, três runs: o
  // "# Réplica à contestação" vinha primeiro, e endereçamento, número do processo e qualificação entravam
  // nas dez linhas, empurrando a síntese para fora). O cabeçalho só acaba no primeiro título ou parágrafo
  // que não é dele depois do título de abertura.
  const cabecalho = (x) => ENDERECO.test(x) || PROCESSO.test(x) || QUALIFICACAO.test(x);
  const temCabecalho = blocos.slice(0, 6).some((b) => !b.titulo && cabecalho(b.texto.replace(/\s+/g, ' ').trim()));
  for (const [i, b] of blocos.entries()) {
    if (saida.length >= limite) break;
    const texto = b.texto.replace(/\s+/g, ' ').trim();
    if (!comecou) {
      if (b.titulo && !ENDERECO.test(texto)) {
        if (!(i === 0 && temCabecalho)) comecou = true;
      } else if (cabecalho(texto)) continue;
      else comecou = true;
    }
    if (FECHO.test(texto)) continue;
    if (b.titulo) { saida.push(texto.replace(/\*\*/g, '')); continue; }
    const fs = frases(texto);
    if (!fs.length) continue;
    saida.push(fs[0]);
    for (const f of fs.slice(1)) { if (saida.length >= limite) break; if (NUMERO.test(f)) saida.push(f); }
  }
  return saida.slice(0, limite);
}

function despachoDoVerificadorDePersuasao({ code, run, minuta, pesquisa, linhaDeAtaque = null, relatorioAnterior = null, voz = null, dezLinhas = null } = {}) {
  return [
    `Verificador de persuasão do run ${run} (squad ${code})${voz ? `, voz ${voz}` : ''}: a peça sobrevive ao resumo de triagem antes de o juiz ler? Você só lê.`,
    despachoLista('Leia:', [`a minuta: ${minuta}`, pesquisa ? `a pesquisa jurídica: ${pesquisa}` : null].filter(Boolean)),
    linhaDeAtaque ? `Linha de ataque do profissional (literal, do foco; item obrigatório do inventário): "${linhaDeAtaque}"` : 'O profissional não deu linha de ataque: confira só pedido e teses.',
    'A âncora de cada tese (o Tema, a súmula ou o repetitivo que a governa) sai da pesquisa jurídica do run, que a trouxe do servidor de referência com id, selo e URL oficial; não busque no acervo local (`acervo/`, `_index.yaml`): tese sem âncora na pesquisa é `[TEMA A CONFERIR]`.',
    relatorioAnterior ? `Modo reconferência: o relatório anterior está em ${relatorioAnterior}; confira se cada fix de alta dele foi resolvido na minuta corrigida, sem abrir frente nova.` : '',
    Array.isArray(dezLinhas) && dezLinhas.length ? ['O resumo de triagem (o passo 1) são estas linhas, escolhidas pelo código pela regra do passo 1 (títulos, a primeira frase de cada bloco e as frases com número, na ordem da peça, sem endereçamento, qualificação nem fecho). Use-as como estão: não refaça a seleção nem conte de outro jeito, para que a mesma frente dê sempre o mesmo resumo.', ...dezLinhas.map((l, i) => `${i + 1}. ${l}`)].join('\n') : '',
    'Devolva o resumo de triagem hostil (dez linhas, extrativo), o inventário com SOBREVIVE / PERDIDO, a âncora de cada tese no Tema que a governa e APROVADO ou REPROVADO, com os fixes com gravidade no prefixo (`alta:` para pedido, tese principal, linha de ataque e Tema não ancorado da tese principal; `media:` para o resto).',
  ].filter(Boolean).join('\n\n');
}

/**
 * O revisor do squad (`revisor-squad`): a marca na primeira linha (o hook SubagentStop a lê), a
 * persona, o step, a rubrica e o `despacho_do_revisor` do código, literal e sem tarefa a mais
 * (medido em 09/10/2026: o despacho improvisado custou 5 horas).
 */
function despachoDoRevisorDoSquad({ marca, code, run, stepId, stepNome, persona = {}, leituras = {}, entrada, outrasEntradas = [], rubrica = null, despachoDoCodigo = '', saida, fixesAnteriores = [], saber = '' } = {}) {
  return [
    marca,
    despachoPersona(persona),
    `Papel neste run: revisor, no step ${stepId}${stepNome ? ` (${stepNome})` : ''} do squad ${code}, run ${run}, em contexto fresco: quem redigiu não julga.`,
    despachoLeituras(leituras),
    entrada ? `A minuta a revisar (caminho resolvido pelo código): ${entrada}` : '',
    despachoLista('Também na entrada:', outrasEntradas),
    rubrica ? `A rubrica da meta, pública no squad: ${rubrica}` : '',
    saber,
    DESPACHO_LEI_E_JURIS,
    fixesAnteriores.length ? despachoLinhas(['Os fixes do ciclo anterior: confira cada um primeiro (aplicado, não aplicado, regressão); não aplicado e regressão são `alta`; defeito novo só reprova se for crítico ou alto:', ...fixesAnteriores.map((f) => `- ${f}`)]) : '',
    despachoDoCodigo,
    saida ? despachoLinhas([`Grave o veredito em ${saida}, com o bloco YAML \`verdict\`/\`fixes\`/\`ajustes\`/\`rubrica\` no topo e a gravidade no prefixo de cada correção (só \`critica\` e \`alta\` sustentam REJECT).`, DESPACHO_ORDEM_DE_GRAVAR]) : '',
  ].filter(Boolean).join('\n\n');
}

/** Os ataques do contraditor, iguais no red-team, no pré-mortem e quando ele faz o step do pré-mortem sozinho. */
const DESPACHO_ATAQUES_DO_CONTRADITOR = 'Devolva a tabela com os TRÊS ataques mais fortes que a parte contrária faria, um de cada natureza (FATO, DIREITO, FORMA), e, para cada um, ANTECIPADO (e onde) ou DESCOBERTO. Nada de fato fora dos autos; sem web. Tema, súmula e precedente do ataque de DIREITO vêm da pesquisa jurídica do run (do servidor de referência), nunca do acervo local; o que a pesquisa não traz vai como `[TEMA A CONFERIR]`.';

/** O contraditor (read-only, não vota): red-team na aprovação ou pré-mortem na fase zero. */
function despachoDoContraditor({ code, run, minuta = null, pesquisa = null, outrasEntradas = [], modo = 'red-team', destino } = {}) {
  return [
    `Contraditor do run ${run} (squad ${code}), modo ${modo === 'pre-mortem' ? 'pré-mortem (fase zero, antes da redação)' : 'red-team (antes da aprovação da minuta)'}. Você não vota e não corrige: gera os ataques.`,
    despachoLista('Leia:', [minuta ? `a minuta: ${minuta}` : null, pesquisa ? `a pesquisa jurídica: ${pesquisa}` : null, ...outrasEntradas].filter(Boolean)),
    DESPACHO_ATAQUES_DO_CONTRADITOR,
    `${DESPACHO_SO_LEITURA} Destino do retorno: ${destino}.`,
  ].filter(Boolean).join('\n\n');
}

/**
 * O saber das skills aprovadas, dentro do despacho do redator e do revisor (0.9.158). Medido em sete
 * runs: o redator abriu 35% das skills que o despacho só citava pelo caminho e o revisor, 26%; em mais da
 * metade dos despachos, nenhuma. O que o subagente lê com certeza é o despacho, e por isso vão nele as
 * três seções da skill revisada que decidem o trabalho; o resto fica no arquivo. Skill sem nenhuma das
 * três (formato antigo) fica só com o caminho, como antes.
 */
const SECOES_DO_SABER = ['O que decide', 'Armadilhas', 'O que entregar'];
const LIMITE_DO_SABER = Object.freeze({ porSkill: 5000, total: 18000 });

function secaoDaSkill(texto, nome) {
  const m = String(texto || '').match(new RegExp(`^## ${nome}[ \\t]*\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, 'm'));
  return m && m[1].trim() ? m[1].trim() : null;
}

function saberDasSkills(skills = [], { papel = 'redator', limite = LIMITE_DO_SABER, abertura: aberturaDada = null, continua = null } = {}) {
  const blocos = [];
  const fora = [];
  let total = 0;
  for (const { id, texto, caminho } of skills) {
    const partes = SECOES_DO_SABER.map((nome) => {
      const corpo = secaoDaSkill(texto, nome);
      return corpo ? `### ${nome}\n\n${corpo}` : null;
    }).filter(Boolean);
    if (!partes.length) continue;
    let corpo = partes.join('\n\n');
    if (corpo.length > limite.porSkill) {
      const corte = corpo.lastIndexOf('\n', limite.porSkill);
      // Corta na quebra de linha mais próxima do limite; uma linha longa demais é cortada no limite.
      corpo = `${corpo.slice(0, corte > limite.porSkill * 0.6 ? corte : limite.porSkill).trimEnd()}\n\n${continua || `[continua em ${caminho || `skills/${id}/SKILL.md`}]`}`;
    }
    if (total + corpo.length > limite.total) { fora.push(id); continue; }
    total += corpo.length;
    blocos.push(`## Skill \`${id}\`\n\n${corpo}`);
  }
  if (!blocos.length) return '';
  const abertura = aberturaDada || (papel === 'revisor'
    ? 'O saber das skills aprovadas neste run, nas seções que decidem o trabalho (o texto está abaixo; o arquivo de cada skill tem o resto). Julgue a minuta também por ele: critério que decide o caso e foi ignorado, ou armadilha em que a minuta caiu, é fix com a gravidade do efeito na peça.'
    : 'O saber das skills aprovadas neste run, nas seções que decidem o trabalho (o texto está abaixo; o arquivo de cada skill tem o resto). Use os critérios como ferramenta, não como lista a cumprir: aplique o que serve à tese do cliente e ao foco aprovado, nos fatos dos autos; critério que não cabe no caso, ou cujo pedido contrariaria o interesse do cliente, fica de fora. Evite cada armadilha. A skill não aumenta a peça nem acrescenta pedido, e não é texto a copiar.');
  return [
    abertura,
    `<saber-das-skills>\n${blocos.join('\n\n')}\n</saber-das-skills>`,
    fora.length ? `Não couberam aqui pelo tamanho (leia no arquivo, se o caso pedir): ${fora.map((x) => `\`${x}\``).join(', ')}.` : '',
  ].filter(Boolean).join('\n\n');
}

// ── O despacho enxuto do redator (plano "mais solto", F2 e F3, 11/12/2026) ────────────────────
// Medido no run real de uma petição inicial (0.9.157): antes da primeira linha, o redator lia cerca de 100
// KB (persona 9 KB, step 7 KB, quatro tarefas 26 KB, contrato de redação 21 KB, quatro skills), e as
// tarefas em sequência davam quatro partes coladas, sem um argumento que atravessasse a peça. Aqui o
// código monta o que ele precisa ler antes de escrever, até o teto: a persona num parágrafo, o que a peça
// precisa ter (das tarefas, por código), o caso e as provas, as exigências que mais reprovam (do contrato,
// por código), o essencial do guia e o saber das skills no que sobrar. O resto (o agente, o step, as
// tarefas, o contrato inteiro, o guia com os exemplos, as skills) vira material de apoio, por caminho, e
// os gates por código continuam inteiros depois da redação.

/** O teto do despacho do redator, em bytes UTF-8 (o conteúdo que ele lê antes de escrever). */
const TETO_DO_DESPACHO_DO_REDATOR = 15000;

const bytesDoTexto = (t) => new TextEncoder().encode(String(t ?? '')).length;
const semAcentoNoDespacho = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Corta no fim de frase mais próximo do limite (ou no limite), com reticências. */
function cortarNaFrase(texto, max) {
  const s = String(texto ?? '').replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  const c = s.slice(0, max);
  const fim = Math.max(c.lastIndexOf('. '), c.lastIndexOf('; '));
  return `${(fim > max * 0.5 ? c.slice(0, fim + 1) : c.slice(0, max - 1)).trim()}…`;
}
const semFrontmatter = (t) => String(t ?? '').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');
/** O corpo de uma seção `#..# Título` (até o próximo título do mesmo nível ou maior), pela regra no título. */
function corpoDaSecao(texto, regra) {
  const linhas = String(texto ?? '').split(/\r?\n/);
  for (let i = 0; i < linhas.length; i += 1) {
    const h = linhas[i].match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (!h || !regra.test(semAcentoNoDespacho(h[2]))) continue;
    const corpo = [];
    for (let j = i + 1; j < linhas.length; j += 1) {
      const outro = linhas[j].match(/^\s{0,3}(#{1,6})\s+/);
      if (outro && outro[1].length <= h[1].length) break;
      corpo.push(linhas[j]);
    }
    return corpo.join('\n').trim();
  }
  return '';
}
const primeiroParagrafo = (t) => (String(t ?? '').split(/\n\s*\n/).map((p) => p.trim()).find((p) => p && !/^(?:#|```|>|\||-{3})/.test(p)) || '');

/**
 * A persona em um parágrafo: quem é (nome e título) e o papel, do `### Role` do agente (ou do primeiro
 * parágrafo da persona), sem os princípios, o vocabulário e os anti-padrões, que ficam no arquivo.
 */
function personaEmUmParagrafo(textoDoAgente, { nome, titulo, papelResumo } = {}, max = 360) {
  const corpo = semFrontmatter(textoDoAgente);
  const role = corpoDaSecao(corpo, /^(?:role|papel)$/) || corpoDaSecao(corpo, /^persona$/) || '';
  const paragrafo = role ? role.split(/\n\s*\n/).filter((p) => p.trim() && !/^#/.test(p.trim())).join(' ') : (papelResumo || primeiroParagrafo(corpo));
  const quem = [nome, titulo ? `(${titulo})` : null].filter(Boolean).join(' ');
  const texto = cortarNaFrase(paragrafo, max);
  return quem ? `Você é ${quem}${texto ? `. ${texto}` : '.'}` : texto;
}

/** A tarefa do agente, em uma linha: o título, o que ela entrega e até dois vetos, cortados. */
function tarefaEmUmaLinha(texto, caminho = '') {
  const t = String(texto ?? '');
  const nomeFm = (t.match(/^task:[ \t]*["']?([^"'\n]+)/m) || [])[1];
  const corpo = semFrontmatter(t);
  const h1 = corpo.match(/^#\s+(.+)$/m);
  const id = (nomeFm || (h1 && h1[1]) || String(caminho).split('/').pop().replace(/\.md$/, '')).trim();
  const titulo = id.replace(/[-_]+/g, ' ').replace(/^./, (c) => c.toUpperCase());
  const depoisDoTitulo = h1 ? corpo.slice(h1.index + h1[0].length) : corpo;
  const descricao = primeiroParagrafo(depoisDoTitulo.split(/^##\s/m)[0]) || (t.match(/^\s+-\s*bloco:\s*(.+)$/m) || [])[1] || '';
  const veto = corpoDaSecao(corpo, /^(?:veto conditions|condicoes de veto|veto)$/);
  const vetos = veto.split(/\r?\n/).map((l) => l.match(/^\s*(?:\d+[.)]|[-*])\s+(.+)$/)).filter(Boolean).map((m) => cortarNaFrase(m[1], 140)).slice(0, 1);
  return `- **${titulo}**: ${cortarNaFrase(descricao, 180) || 'ver a tarefa no material de apoio.'}${vetos.length ? ` Não pode: ${vetos.join(' ')}` : ''}`;
}

/**
 * "O que a peça precisa ter", montado por código das tarefas do agente: o conteúdo de cada tarefa, na ordem
 * da peça, e não a ordem de trabalho. As tarefas inteiras ficam no material de apoio.
 */
function oQueAPecaPrecisaTer(tarefas = []) {
  const linhas = (Array.isArray(tarefas) ? tarefas : []).filter((x) => x && x.texto).map((x) => tarefaEmUmaLinha(x.texto, x.caminho));
  if (!linhas.length) return '';
  return ['## O que a peça precisa ter', 'Das tarefas do seu agente, pelo código, na ordem da peça: partes de UMA peça escrita numa passada, não etapas; o argumento atravessa a peça da síntese aos pedidos.', ...linhas].join('\n');
}

/**
 * As exigências dos gates que mais reprovam a primeira versão, escolhidas por código do contrato de redação
 * do run, na ordem medida: nos 11 runs com ledger guardado (167 correções de revisor, conferente e gate de
 * persuasão, fora as do profissional), 68 eram fato contra a folha ou sem âncora, 58 síntese ou pedido fora
 * das dez linhas do triador, 23 citação fora da pesquisa ou imprecisa, 6 documento fora do índice. A quarta
 * é a forma de peça e a nota ao revisor (o Redação Gate). O contrato inteiro continua no arquivo, e o gate
 * por código o confere inteiro depois da redação, devolvendo só o que falhou.
 */
function exigenciasQueMaisReprovam(contrato = null, { max = 4 } = {}) {
  const c = contrato && typeof contrato === 'object' ? contrato : {};
  const docs = c.folhas && Array.isArray(c.folhas.documentos) ? c.folhas.documentos : [];
  const s = c.sintese || null;
  const cit = c.citacao || {};
  const nota = c.cobertura || {};
  const out = [];
  const listaDeDocs = docs.length ? ` O índice tem ${docs.length} documento(s): ${cortarNaFrase(docs.map((d) => `${d.doc} (${String(d.arquivo || '').replace(/\.[a-z0-9]+$/i, '')}${d.num ? `, fls. ${d.folha_inicial}` : ''})`).join('; '), 240)}; documento fora dele não se cita como juntado (vira pedido de juntada ou diligência).` : '';
  out.push(`**Fato com a folha que o sustenta.** Cada fato leva a folha (fls. N, ou Doc. N, p. N) que você conferiu, no fim do parágrafo ou da frase que precisa dela, sem remissão em cada oração; o que a folha não diz não é fato, e data, valor e nome saem da folha, não do resumo.${listaDeDocs}`);
  if (s) {
    const aceitas = Array.isArray(s.palavras_aceitas) ? s.palavras_aceitas.slice(0, 3).join(', ') : 'Síntese';
    const linha = s.linha_de_ataque ? ` Abre com a linha de ataque do foco, literal e sem o rótulo: "${cortarNaFrase(s.linha_de_ataque, 300)}"` : '';
    out.push(`**A síntese carrega a peça em dez linhas.** Título aceito (${aceitas}), logo no começo, prosa de até 220 palavras sem lista nem rótulo.${linha} Leva o pedido principal e o subsidiário (e a tutela, se houver) e a tese principal com o fundamento pelo número: o triador lê só o título, a síntese e a primeira frase de cada seção, e o que não estiver ali se perde.`);
  } else {
    out.push('**Abertura que diz o essencial.** As primeiras linhas dizem o que se pede e por quê, com a tese principal e o fundamento que a governa.');
  }
  const diplomas = Array.isArray(cit.diplomas_da_pesquisa) && cit.diplomas_da_pesquisa.length ? ` Diplomas abertos na pesquisa: ${cit.diplomas_da_pesquisa.slice(0, 12).join(', ')}.` : '';
  out.push(`**Citação só da pesquisa, como ela escreve; lei também.** Lei (todo artigo de código ou de lei, mesmo o que parece óbvio, como o que dá o recurso ou a competência), súmula, Tema e precedente só da pesquisa do run ou do servidor de referência, nunca de memória: o artigo que a pesquisa não traz e a peça precisa, confira antes no servidor (\`npx legalsquad ref resolver "<artigo e diploma>"\`) ou marque \`[TEMA A CONFERIR]\`. Tribunal, número, data e tese como a pesquisa traz; o precedente se descreve pelo que ela diz que ele decidiu, e entre aspas só vai o trecho que ela transcreve; artigo sempre com o diploma na mesma oração ("art. 300 do CPC").${diplomas}`);
  out.push(`**Forma de peça; o que é do profissional, na nota.** ${c.forma ? 'Endereçamento, preâmbulo, síntese, fatos, um tópico por tese com título afirmativo, pedidos em alíneas, fecho; ' : ''}parágrafo até 160 palavras, zero travessão, sem ficha de análise ("Ônus:", "Prova:"). Status, diligências, riscos e prazo vão só na nota ao revisor, no fim, entre \`${nota.nota_inicio || '<!-- nota-ao-revisor:inicio -->'}\` e \`${nota.nota_fim || '<!-- nota-ao-revisor:fim -->'}\`; marcador de pendência curto, só para o dado procurado e não achado.`);
  return out.slice(0, Math.max(1, max));
}

const REF_DE_FOLHA = /\b(?:e-?fls?\.|fls?\.|f\.)\s*\d+(?:\s*(?:[-–]|a|e)\s*\d+)?|\bDoc\.\s*\d+(?:,\s*pp?\.\s*\d+(?:\s*[-–]\s*\d+)?)?|\bID\s*\d{6,}/gi;
const PALAVRAS_VAZIAS_DO_MAPA = new Set('para como pela pelo pelos pelas que com sem mais esta este esse essa isso entre sobre desde quando onde qual quais porque nao sim tese teses prova provas folha folhas autor autora reu partes parte caso pedido pedidos sobre todo toda cada'.split(' '));
const troncosDoMapa = (t) => new Set(semAcentoNoDespacho(t).split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !PALAVRAS_VAZIAS_DO_MAPA.has(w)).map((w) => w.slice(0, 6)));

/**
 * As linhas do mapa das provas que a fase zero gravou: a seção `## Mapa das provas` (o leitor a entrega
 * desde o plano "mais solto"), ou, nos artefatos antigos, toda linha de tabela ou de lista que tem folha.
 * Cada linha vira `{ folhas, texto }`.
 */
function linhasDoMapaDasProvas(textos = []) {
  const out = [];
  for (const bruto of (Array.isArray(textos) ? textos : [textos])) {
    const texto = String(bruto ?? '');
    const mapa = corpoDaSecao(texto, /^mapa das provas\b/);
    const fonte = mapa || texto;
    for (const linha of fonte.split(/\r?\n/)) {
      if (!/^\s*(?:\||[-*+]\s|\d+[.)]\s)/.test(linha) || /^\s*\|\s*:?-{3}/.test(linha)) continue;
      const folhas = [...new Set((linha.match(REF_DE_FOLHA) || []).map((f) => f.replace(/\s+/g, ' ').trim()))];
      if (!folhas.length) continue;
      out.push({ folhas, texto: cortarNaFrase(linha.replace(/\|/g, ' ').replace(/\*\*/g, ''), 400), doMapa: Boolean(mapa) });
      if (out.length >= 600) return out;
    }
  }
  return out;
}

/**
 * As teses aprovadas, com a razão e as provas, por código: cada tese do foco com o fundamento que a pesquisa
 * lhe deu (a tabela "Tema que governa cada tese") e as folhas que a sustentam (as que a própria tese cita e
 * as linhas do mapa da fase zero que tratam do mesmo assunto). É rumo para o redator ir à prova, não texto a
 * reproduzir.
 */
function tesesComAsProvas({ teses = [], temas = [], mapa = [] } = {}, { maxTeses = 6, maxFolhas = 4, max = 1300 } = {}) {
  const lista = (Array.isArray(teses) && teses.length ? teses : (Array.isArray(temas) ? temas.map((t) => t.tese) : [])).filter(Boolean).slice(0, maxTeses);
  if (!lista.length) return [];
  const linhas = [];
  let total = 0;
  for (const tese of lista) {
    const tt = troncosDoMapa(tese);
    const comum = (txt) => { let n = 0; for (const w of troncosDoMapa(txt)) if (tt.has(w)) n += 1; return n; };
    const rotulo = (String(tese).match(/^\s*(T\d+[a-z]?)\b/i) || [])[1];
    const tema = (Array.isArray(temas) ? temas : []).map((t) => ({ t, n: (rotulo && new RegExp(`\\b${rotulo}\\b`, 'i').test(t.tese) ? 5 : 0) + comum(t.tese) }))
      .filter((x) => x.n >= 2).sort((a, b) => b.n - a.n)[0];
    const proprias = [...new Set((String(tese).match(REF_DE_FOLHA) || []).map((f) => f.trim()))];
    const doMapa = (Array.isArray(mapa) ? mapa : []).map((l) => ({ l, n: comum(l.texto) + (l.doMapa ? 1 : 0) })).filter((x) => x.n >= 2)
      .sort((a, b) => b.n - a.n).flatMap((x) => x.l.folhas);
    const folhas = [...new Set([...proprias, ...doMapa])].slice(0, maxFolhas);
    const linha = `- ${cortarNaFrase(tese, 150)}${tema ? ` · fundamento na pesquisa: ${cortarNaFrase(tema.t.autoridade, 110)}` : ''} · folhas: ${folhas.length ? folhas.join('; ') : 'o mapa não aponta; ache-as no sumário'}`;
    if (total + linha.length > max) break;
    total += linha.length;
    linhas.push(linha);
  }
  return linhas;
}

/**
 * Uma lista de caminhos em pouco espaço: os que moram na mesma pasta vão juntos (`pasta/{a.md, b.md}`), e as
 * skills, cada uma na sua pasta, pela pasta de cima (`skills/{x, y}/SKILL.md`). Os caminhos absolutos longos
 * eram a metade do material de apoio.
 */
function caminhosCompactos(lista = []) {
  const grupos = new Map();
  for (const c of (Array.isArray(lista) ? lista : []).filter(Boolean)) {
    const partes = String(c).split('/');
    const skill = partes.length > 2 && partes.at(-1) === 'SKILL.md';
    const chave = skill ? `${partes.slice(0, -2).join('/')}/\u0000/SKILL.md` : `${partes.slice(0, -1).join('/')}/\u0000`;
    const item = skill ? partes.at(-2) : partes.at(-1);
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave).push(item);
  }
  return [...grupos.entries()].map(([chave, itens]) => chave.replace('\u0000', itens.length > 1 ? `{${itens.join(', ')}}` : itens[0])).join('; ');
}

/**
 * O despacho enxuto do redator. Pura: quem chama lê os arquivos e passa os textos e os caminhos. Os blocos
 * essenciais entram inteiros; o saber das skills entra no que sobrar do teto (e o que não couber fica no
 * arquivo da skill, listado no material de apoio). Correções, ajustes e pedidos do profissional são dado do
 * caso e vão inteiros, fora da conta do teto.
 */
function despachoDoRedator({
  marca = null, code, run, stepId, stepNome, modo = 'primeira', persona = '', tarefas = [],
  caso = {}, provas = {}, contrato = null, guia = '', saber = [], apoio = {}, extras = [],
  fixes = [], ajustes = [], minutaAnterior = null, preVoo = [], saidas = [], teto = TETO_DO_DESPACHO_DO_REDATOR,
} = {}) {
  const corrigindo = modo !== 'primeira' && (fixes.length || ajustes.length);
  const cabeca = despachoLinhas([
    marca,
    persona,
    `Papel neste run: redator, no step ${stepId}${stepNome ? ` (${stepNome})` : ''} do squad ${code}, run ${run}. ${corrigindo
      ? 'Nesta volta você corrige a versão anterior no lugar, sem reescrever o que não foi apontado.'
      : 'Escreva a peça inteira numa passada, do endereçamento ao fecho; onde o step ou o agente mandam executar tarefas em sequência, vale este despacho.'} Antes de escrever, leia este despacho e o material do caso; o material de apoio, no fim, é para consultar quando precisar.`,
  ]);
  const faseZero = Array.isArray(caso.faseZero) ? caso.faseZero : [];
  const doCaso = despachoLista('## O caso (leia antes de escrever)', [
    caso.foco ? `Foco aprovado no diagnóstico (teses, pedidos, linha de ataque e o que a peça não pode; manda no conteúdo): ${caso.foco}` : null,
    caso.pesquisa ? `Pesquisa jurídica do run (a única fonte de lei e jurisprudência): ${caso.pesquisa}` : null,
    faseZero.length ? `Leitura da fase zero (o mapa: o que está em cada folha e o que prova; pista, não fonte do fato): ${caminhosCompactos(faseZero)}` : null,
    caso.intake ? `Intake: ${caso.intake}` : null,
    ...(Array.isArray(caso.outros) ? caso.outros : []),
  ].filter(Boolean));
  const teses = Array.isArray(provas.teses) ? provas.teses : [];
  const blocoDasProvas = despachoLinhas([
    '## As provas',
    `${provas.sumario ? `Sumário do caso (o mapa dos autos, nunca fonte de citação): ${provas.sumario}. ` : ''}${provas.autos ? `Os autos: ${provas.autos} (o \`documento.md\` de cada documento, em \`_md/<documento>/\`)${provas.comandoDaFolha ? `; a folha se abre com \`${provas.comandoDaFolha}\`` : ''}.` : ''}`.trim() || null,
    'Antes de escrever cada tese, abra as folhas que a sustentam e escreva o fato pelo que a folha diz, não pelo resumo do leitor ou da pesquisa: o detalhe que decide está na prova. Nenhum fato fora das provas: o que nenhuma folha nem o relato do cliente sustenta não entra como fato (vira pedido de prova ou nota ao revisor).',
    teses.length ? ['As teses aprovadas, com o fundamento e as folhas (por código; são o rumo e a razão de cada tese, não texto a reproduzir: o argumento é seu, a partir das provas e da pesquisa):', ...teses].join('\n') : null,
  ]);
  const exigencias = exigenciasQueMaisReprovam(contrato);
  const blocoDasExigencias = ['## O que mais reprova (o gate confere o resto depois da redação e devolve só o que falhar)', ...exigencias.map((e, i) => `${i + 1}. ${e}`)].join('\n');
  const blocoDoGuia = guia ? `## Como escrever\n${String(guia).replace(/^#[^\n]*\n+/, '').trim()}` : '';
  const regras = despachoLinhas([
    '## O que não muda',
    `- ${DESPACHO_LEI_E_JURIS}`,
    modo === 'primeira' ? '- Precedente com o trecho do voto na pesquisa entra pela razão de decidir aplicada aos fatos, com citação curta e literal; `[RAZÃO NÃO LIDA]` não sustenta tese principal; o contrário que a pesquisa aponta, antecipe.' : null,
    '- Revisão humana: a minuta é rascunho técnico para o profissional; nada se protocola nem se envia daqui.',
  ]);
  // F4: a correção é no lugar. O redator copia a versão anterior para a saída e troca só o trecho de cada fix
  // (o revisor enxuto o devolve como `| trecho: "..." | entra: "..."`), sem reescrever nem reler a peça.
  const pontuais = fixes.filter((f) => correcaoPontual(f)).length;
  const correcao = fixes.length
    ? despachoLinhas([
      `Modo correção, no lugar: copie a versão anterior${minutaAnterior ? ` (${minutaAnterior})` : ''} para o caminho de saída e aplique só estas correções, na ordem de gravidade, com Edit no trecho que cada uma aponta. ${pontuais ? 'Na correção com `trecho:` e `entra:`, o trecho sai e o texto de `entra` entra no lugar; se o trecho não estiver literal na minuta, ache a frase que ele descreve. ' : ''}Ajuste só a costura da frase vizinha quando a troca a quebrar; não reescreva, não reordene e não releia a peça atrás de outra coisa: o que não foi apontado fica como está. O fato novo sai da folha (abra-a) e a citação nova, da pesquisa ou do servidor; explicação ao profissional vai à nota ao revisor, nunca ao corpo. Grave a versão seguinte no caminho de saída.`,
      ...fixes.map((f) => `- ${fixParaORedator(f)}`),
    ])
    : ajustes.length
      ? despachoLinhas([`Modo ajustes: aplique só estes ajustes de forma sobre ${minutaAnterior || 'a versão anterior'}, sem tocar em citação, tese ou pedido; grave a versão seguinte no caminho de saída:`, ...ajustes.map((f) => `- ${f}`)])
      : '';
  const tarefasDeApoio = Array.isArray(apoio.tarefas) ? apoio.tarefas : [];
  const skillsDeApoio = Array.isArray(apoio.skills) ? apoio.skills : [];
  const apoioLista = [
    apoio.agente ? `a sua definição completa (princípios, vocabulário, anti-padrões): ${apoio.agente}` : null,
    apoio.passo ? `o step (processo e condições de veto): ${apoio.passo}` : null,
    tarefasDeApoio.length ? `as tarefas (o formato e o exemplo de cada parte): ${caminhosCompactos(tarefasDeApoio)}` : null,
    apoio.contrato ? `o contrato de redação inteiro (todas as exigências dos gates, a lista fechada de citações da pesquisa e o índice de documentos): ${apoio.contrato}` : null,
    apoio.guia ? `o guia de redação inteiro, com os exemplos da skill de redação da área: ${apoio.guia}` : null,
    apoio.rubrica ? `a rubrica da meta: ${apoio.rubrica}` : null,
    skillsDeApoio.length ? `as skills aprovadas no run (o resto de cada uma): ${caminhosCompactos(skillsDeApoio)}` : null,
    ...(Array.isArray(apoio.outros) ? apoio.outros : []),
  ].filter(Boolean);
  const blocoDeApoio = despachoLista('## Material de apoio (consulte quando precisar; não é leitura obrigatória)', apoioLista);
  const fecho = despachoLinhas([
    preVoo.length ? `Pré-voo antes de devolver (os gates que rodam depois; corrija \`ok: false\` e \`alta\`): ${preVoo.map((c) => `\`${c}\``).join('; ')}.` : null,
    despachoSaida(saidas, { veto: false }),
  ]);
  // Na correção no lugar, o guia e o saber das skills ficam no material de apoio: a volta troca trechos, não escreve a peça.
  const guiaDoModo = correcao ? '' : blocoDoGuia;
  const essenciais = [cabeca, correcao ? null : oQueAPecaPrecisaTer(tarefas), doCaso, blocoDasProvas, blocoDasExigencias, guiaDoModo, regras, ...extras, blocoDeApoio, fecho].filter(Boolean);
  // O que é dado do caso (correções, ajustes, extras do run) não conta no teto: ele mede a instrução.
  const usado = bytesDoTexto(essenciais.join('\n\n')) - extras.reduce((n, x) => n + bytesDoTexto(x), 0);
  const sobra = teto - usado - 150;
  let blocoDoSaber = '';
  if (!correcao && Array.isArray(saber) && saber.length && sobra > 700) {
    const skills = saber.map((s) => ({ ...s, texto: soDecideEArmadilhas(s.texto) }));
    let total = sobra - ABERTURA_DO_SABER_ENXUTO.length - 120;
    for (let i = 0; i < 12 && total > 300; i += 1) {
      const porSkill = Math.max(300, Math.floor(total / skills.length) - 60);
      blocoDoSaber = saberDasSkills(skills, { papel: 'redator', limite: { porSkill, total }, abertura: ABERTURA_DO_SABER_ENXUTO, continua: '[continua no arquivo da skill]' });
      if (bytesDoTexto(blocoDoSaber) <= sobra) break;
      blocoDoSaber = '';
      total = Math.floor(total * 0.95);
    }
  }
  const partes = [cabeca, correcao ? null : oQueAPecaPrecisaTer(tarefas), doCaso, blocoDasProvas, blocoDasExigencias, guiaDoModo, blocoDoSaber, regras, ...extras, correcao, blocoDeApoio, fecho];
  return partes.filter(Boolean).join('\n\n');
}

/** A abertura do saber no despacho enxuto: a mesma regra ("ferramenta, não lista") que venceu a bancada, em menos espaço. */
const ABERTURA_DO_SABER_ENXUTO = 'O saber das skills aprovadas (o que decide e as armadilhas; o arquivo de cada uma tem o resto). Use como ferramenta, não como lista a cumprir: aplique o que serve à tese do cliente e ao foco aprovado, nos fatos dos autos, e evite as armadilhas; a skill não aumenta a peça nem acrescenta pedido.';

/** Do saber da skill, no despacho enxuto, só "O que decide" e "Armadilhas": "O que entregar" já está no que a peça precisa ter. */
function soDecideEArmadilhas(texto) {
  return String(texto ?? '').replace(/^## O que entregar[ \t]*\n[\s\S]*?(?=^## |(?![\s\S]))/m, '');
}


// ── A revisão que corrige, não que recomeça (plano "mais solto", F4, 11/12/2026) ─────────────────────
// Medido no run real de uma petição inicial (0.9.157, ritmo Equilibrado): 16 versões, três revisões, sete
// redações. Cada revisão devolvia a lista de itens da rubrica, e o redator reescrevia a peça a cada volta,
// remendando. O revisor passa a ler a peça inteira uma vez, achar os três problemas que mais pesam e devolver
// a correção pontual de cada um (o trecho que sai e o texto que entra); o redator a aplica no lugar.

/** O teto do despacho do revisor, em bytes UTF-8 (o que ele lê antes de julgar), o mesmo do redator. */
const TETO_DO_DESPACHO_DO_REVISOR = 15000;

/**
 * Quem julga abre a folha quando o ponto depende de prova (revisor, avaliador da meta e juiz da bancada).
 * Medido na bancada F2/F3 (11/12/2026, alegações finais): o juiz apontou como fato sem lastro as "dez sessões"
 * que a imagem da folha confirmava; o diagnóstico tinha dado a folha como ilegível, e ele se fiou no resumo.
 */
const DESPACHO_FOLHA_NA_PROVA = 'Quando o ponto depende de prova, abra a folha e julgue pelo que ela diz (o texto da folha, ou a imagem quando o texto não a traz), não pelo que o diagnóstico, a leitura da fase zero ou a pesquisa dizem dela: o resumo erra, e a folha que o diagnóstico deu como ilegível pode confirmar a minuta. Folha que não diz o que a frase atribui a ela é falta de fidelidade; frase que a folha confirma não é falta, mesmo contra o resumo.';

/** O formato do fix com a correção pontual, que o redator aplica no lugar. */
const FORMATO_DO_FIX_PONTUAL = 'alta: <o problema e por que pesa no resultado> | trecho: "<o trecho da minuta que sai, literal>" | entra: "<o texto que entra no lugar, pronto>"';

/** A regra do dado público que o código acrescenta ao fim do fix (`fixComRegraDoDadoPublico`): é recado ao redator, não texto da peça. */
const REGRA_NO_FIM_DO_FIX = /\s*\[regra do dado público:[\s\S]*\]\s*$/;

/**
 * A correção pontual de um fix no formato do revisor enxuto (`| trecho: "..." | entra: "..."`), ou null. Tolera
 * o que o leitor do veredito deixa: ele tira as aspas de fora do item e, com elas, a última aspa do `entra`.
 */
function correcaoPontual(fix) {
  const m = String(fix ?? '').replace(REGRA_NO_FIM_DO_FIX, '').match(/^([\s\S]*?)\s*\|\s*trecho:\s*([\s\S]*?)\s*\|\s*entra:\s*([\s\S]*)$/);
  if (!m) return null;
  const limpa = (t) => String(t).trim().replace(/\\+$/, '').replace(/^["“«]/, '').replace(/["”»]$/, '');
  return { problema: m[1].trim(), trecho: limpa(m[2]), entra: limpa(m[3]) };
}

/**
 * A correção pontual está aplicada no texto? Conferível por código (F5): o texto de `entra` está na minuta e o
 * trecho que saía não está mais (salvo quando o `entra` o contém, no acréscimo); com `entra` vazio, o trecho
 * sumiu. Espaços e quebras de linha não contam. `null` quando o fix não é pontual (o código não sabe dizer).
 */
function correcaoAplicada(texto, fix) {
  const c = correcaoPontual(fix);
  if (!c) return null;
  const norm = (t) => String(t ?? '').replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  const t = norm(texto);
  const sai = norm(c.trecho);
  const entra = norm(c.entra);
  if (!entra) return Boolean(sai) && !t.includes(sai);
  if (!t.includes(entra)) return false;
  return !sai || entra.includes(sai) || !t.includes(sai);
}

/**
 * Aplica no texto as correções pontuais cujo `trecho` aparece uma única vez, letra por letra: quem escreveu o texto
 * novo foi o revisor, e o código só o põe no lugar. Trecho repetido ou ausente, texto abreviado ("[...]") e
 * correção sem o par trecho/entra ficam em `restantes`, para quem escreve. Medido em 20/12/2026 (três casos, sete
 * revisões): as 22 correções pontuais apareciam uma única vez na versão que o revisor leu. O fix que leva a regra
 * do dado público também fica para o redator, que busca o dado na fonte (22/12/2026, garantia antecipada: a regra
 * foi colada na v4 como se fosse texto da peça).
 */
function aplicarCorrecoesPontuais(texto, itens = []) {
  let t = String(texto ?? '');
  const aplicadas = [];
  const restantes = [];
  const impar = (x) => (x.match(/"/g) || []).length % 2 === 1;
  const abreviado = /\[\s*(?:\.{3}|…)\s*\]|\(\s*(?:\.{3}|…)\s*\)|\\"/;
  for (const item of itens) {
    const c = REGRA_NO_FIM_DO_FIX.test(String(item ?? '')) ? null : correcaoPontual(item);
    const i = c && c.trecho ? t.indexOf(c.trecho) : -1;
    if (i < 0 || t.indexOf(c.trecho, i + 1) >= 0 || c.trecho === c.entra || (abreviado.test(c.entra) && !abreviado.test(c.trecho)) || /^[<(]/.test(c.entra) !== /^[<(]/.test(c.trecho)) { restantes.push(item); continue; }
    // O leitor do veredito tira a última aspa do item: o `entra` que terminava em citação a recebe de volta.
    const entra = impar(c.entra) && !impar(c.trecho) ? `${c.entra}"` : c.entra;
    t = t.slice(0, i) + entra + t.slice(i + c.trecho.length);
    aplicadas.push(item);
  }
  return { texto: t, aplicadas, restantes };
}

/** O fix como vai ao redator: o pontual reescrito limpo (trecho e entra entre aspas), o outro como veio. */
function fixParaORedator(fix) {
  const c = correcaoPontual(fix);
  const regra = (String(fix ?? '').match(REGRA_NO_FIM_DO_FIX) || [''])[0].trim();
  return c ? `${c.problema} | trecho: "${c.trecho}" | entra: "${c.entra}"${regra ? ` ${regra}` : ''}` : fix;
}

/** Os critérios da meta como régua, não como lista: uma linha por critério, o dispensado dito como tal. */
function criteriosComoRegua(criterios = []) {
  const lista = (Array.isArray(criterios) ? criterios : []).filter((c) => c && c.criterio);
  if (!lista.length) return '';
  return [
    '## A régua (os critérios da meta, os mesmos do avaliador)',
    'Use-os como ferramenta para achar o que pesa, não como lista a percorrer: o que nenhum deles toca e não muda o resultado não vira fix. No bloco `rubrica:` do veredito, uma linha por critério (ATENDE, PARCIAL ou NAO), sem justificar cada um.',
    ...lista.map((c) => (c.dispensado ? `- C${c.n}. DISPENSADO pelo profissional neste run: não julgue por ele.` : `- C${c.n}. ${cortarNaFrase(c.criterio, 400)}`)),
  ].join('\n');
}

/**
 * O despacho enxuto do revisor (F4). Pura: quem chama lê os arquivos e passa os textos e os caminhos. Persona
 * num parágrafo; o caso e as provas por caminho; a régua da meta como ferramenta; o escopo do código (citação é
 * do verificador, número é da calculista, orçamento); os três problemas que mais pesam, cada um com a correção
 * pontual; o saber das skills no que sobrar do teto; o resto (o agente, o step, as skills inteiras) como apoio.
 * Na reconferência, só confere as correções e os parágrafos que mudaram: sem saber das skills.
 */
function despachoDoRevisorEnxuto({
  marca = null, code, run, stepId, stepNome, persona = '', minuta, caso = {}, provas = {}, criterios = [],
  escopo = '', regra = '', avisos = '', reconferencia = '', fixesAnteriores = [], saber = [], apoio = {}, saida,
  teto = TETO_DO_DESPACHO_DO_REVISOR,
} = {}) {
  const cabeca = despachoLinhas([
    marca,
    persona,
    `Papel neste run: revisor, no step ${stepId}${stepNome ? ` (${stepNome})` : ''} do squad ${code}, run ${run}, em contexto fresco: quem redigiu não julga. ${reconferencia
      ? 'Nesta volta você só confere as correções que pediu e os parágrafos que mudaram.'
      : 'Uma passada forte: leia a peça inteira uma vez, como o juiz vai lê-la, ache os três problemas que mais pesam no resultado e devolva a correção pontual de cada um; o redator a aplica no lugar, sem reescrever a peça.'} Antes de julgar, leia este despacho, a minuta e o que o ponto pedir do caso; o material de apoio, no fim, é para consultar quando precisar.`,
  ]);
  const doCaso = despachoLista('## O caso', [
    minuta ? `A minuta a revisar (caminho resolvido pelo código): ${minuta}` : null,
    caso.foco ? `O foco aprovado no diagnóstico (teses, pedidos, linha de ataque e o que a peça não pode): ${caso.foco}` : null,
    caso.pesquisa ? `A pesquisa jurídica do run (a única fonte de citação autorizada): ${caso.pesquisa}` : null,
    ...(Array.isArray(caso.outros) ? caso.outros : []),
  ].filter(Boolean));
  const blocoDasProvas = despachoLinhas([
    '## As provas',
    provas.folhasCitadas ? `As folhas que a minuta cita, cada uma com o texto dela nos autos (escrito pelo código): ${provas.folhasCitadas}. Confira por ele cada afirmação que leva folha; a folha que não diz o que a frase lhe atribui, ou que não existe nos autos, é fix \`alta\`, com a folha certa quando o índice ou o sumário a mostram.` : null,
    `${provas.indice ? `O índice dos autos: ${provas.indice}. ` : ''}${provas.sumario ? `O sumário do caso (o mapa, nunca fonte do fato): ${provas.sumario}. ` : ''}${provas.autos ? `Os autos: ${provas.autos} (o \`documento.md\` de cada documento, em \`_md/<documento>/\`, e as imagens das folhas ao lado).` : ''}`.trim() || null,
    DESPACHO_FOLHA_NA_PROVA,
  ]);
  const regua = reconferencia ? '' : criteriosComoRegua(criterios);
  const comoJulgar = reconferencia ? reconferencia : despachoLinhas([
    '## O que mais pesa',
    'O que faria o juiz negar o pedido ou o profissional não protocolar: a tese principal mal fundada ou fora do foco, o fato contra a folha ou sem folha, a citação que a tabela do verificador contesta ou que não está na pesquisa (lei também), o pedido sem tese ou a tese sem pedido, a peça que não cabe no rito. Estilo, ordem e tamanho só pesam quando escondem a tese do leitor apressado.',
  ]);
  const anteriores = fixesAnteriores.length ? despachoLinhas(['Os fixes do ciclo anterior: confira cada um primeiro (aplicado, não aplicado, regressão); não aplicado e regressão são `alta`; defeito novo só reprova se for crítico ou alto:', ...fixesAnteriores.map((f) => `- ${f}`)]) : '';
  const devolver = despachoLinhas([
    '## O que devolver',
    `No máximo três fixes, os três que mais pesam; o erro de fidelidade (fato sem a folha que o prove, documento ou regra lidos com sentido que não têm, precedente de outra situação usado sem dizer que é por analogia) entra sempre, mesmo além dos três. Cada fix com a correção pontual: o trecho da minuta que sai (literal e curto: a frase, ou o começo do parágrafo, copiado como está, para o redator achá-lo) e o texto que entra no lugar, pronto, com a folha ou a citação da pesquisa que o sustenta. Uma linha por fix, neste formato: \`${FORMATO_DO_FIX_PONTUAL}\`. Para acrescentar o que falta, o trecho é a frase depois da qual o texto entra, e o \`entra\` a repete com o acréscimo; para tirar, o \`entra\` fica vazio.`,
    'Correção que pede reescrever a peça ou uma seção inteira não é correção pontual: diga na prosa do veredito, como observação ao profissional, sem fix. Forma vai em `ajustes:`, com APPROVE. O que você achou e não está entre os três, diga na prosa, sem fix: a próxima volta não abre frente nova.',
    'O arquivo abre com o bloco YAML: `verdict: APPROVE | REJECT`, `fixes:` (uma lista, um item por linha, cada item começando pela gravidade e dois-pontos, assim: `- alta: ...`; nunca em bloco `|-` nem sem a gravidade; gravidades: critica, alta, media ou baixa), `ajustes:` e `rubrica:`. REJECT só com fix `critica` ou `alta`; APPROVE sem fix `critica` nem `alta`. Depois do bloco, a prosa curta: o que pesou, os números que amostrou, o que ficou sem ver.',
  ]);
  const regras = despachoLinhas([
    '## O que não muda',
    `- ${DESPACHO_LEI_E_JURIS}`,
    regra ? `- ${regra}` : null,
    '- Revisão humana: o seu APPROVE não é o do profissional; nada se protocola daqui. Sem travessão no que você escreve.',
  ]);
  const skillsDeApoio = Array.isArray(apoio.skills) ? apoio.skills : [];
  const blocoDeApoio = despachoLista('## Material de apoio (consulte quando precisar; não é leitura obrigatória)', [
    apoio.agente ? `a sua definição completa (princípios e método): ${apoio.agente}` : null,
    apoio.passo ? `o step de revisão (processo e condições de veto): ${apoio.passo}` : null,
    apoio.rubrica ? `a rubrica detalhada da meta: ${apoio.rubrica}` : null,
    skillsDeApoio.length ? `as skills aprovadas no run (o resto de cada uma): ${caminhosCompactos(skillsDeApoio)}` : null,
    apoio.empresa ? `o contexto do escritório: ${apoio.empresa}` : null,
    apoio.memoria ? `a memória do squad: ${apoio.memoria}` : null,
  ].filter(Boolean));
  const fecho = saida ? despachoLinhas([`Grave o veredito em ${saida}.`, DESPACHO_ORDEM_DE_GRAVAR]) : '';
  const fixas = [cabeca, doCaso, blocoDasProvas, comoJulgar, regua, escopo, avisos, anteriores, devolver, regras, blocoDeApoio, fecho];
  // O dado do run (os fixes anteriores, os avisos do código) não conta no teto: ele mede a instrução.
  const usado = bytesDoTexto(fixas.filter(Boolean).join('\n\n')) - bytesDoTexto(anteriores) - bytesDoTexto(avisos);
  const sobra = teto - usado - 150;
  let blocoDoSaber = '';
  if (!reconferencia && Array.isArray(saber) && saber.length && sobra > 700) {
    const skills = saber.map((x) => ({ ...x, texto: soDecideEArmadilhas(x.texto) }));
    let total = sobra - ABERTURA_DO_SABER_DO_REVISOR.length - 120;
    for (let i = 0; i < 12 && total > 300; i += 1) {
      const porSkill = Math.max(300, Math.floor(total / skills.length) - 60);
      blocoDoSaber = saberDasSkills(skills, { papel: 'revisor', limite: { porSkill, total }, abertura: ABERTURA_DO_SABER_DO_REVISOR, continua: '[continua no arquivo da skill]' });
      if (bytesDoTexto(blocoDoSaber) <= sobra) break;
      blocoDoSaber = '';
      total = Math.floor(total * 0.95);
    }
  }
  return [cabeca, doCaso, blocoDasProvas, comoJulgar, regua, blocoDoSaber, escopo, avisos, anteriores, devolver, regras, blocoDeApoio, fecho].filter(Boolean).join('\n\n');
}

/** A abertura do saber no despacho do revisor: o mesmo "ferramenta, não lista" do redator. */
const ABERTURA_DO_SABER_DO_REVISOR = 'O saber das skills aprovadas (o que decide e as armadilhas; o arquivo de cada uma tem o resto). Use como ferramenta, não como lista: o critério que decide o caso e a minuta ignorou, ou a armadilha em que ela caiu, entra entre os três problemas se pesar no resultado; a skill não é checklist a percorrer.';

/**
 * A seção que o leitor da fase zero acrescenta ao artefato (F3): o mapa das provas, além da conclusão. É o
 * que o redator usa para ir à folha que sustenta cada tese, em vez de escrever sobre o resumo.
 */
const DESPACHO_MAPA_DAS_PROVAS = 'Além da conclusão, feche o artefato com a seção `## Mapa das provas`: uma tabela `| Folha | O que está nela | O que prova | Tese ou ponto a que serve |`, uma linha por folha ou documento que você leu e que importa ao caso (a favor ou contra), com a folha como o documento a numera (fls. N, ou Doc. N, p. N). Só o que você leu no `documento.md`; o que prova se diz em uma frase, sem argumentar. É o mapa que o redator usa para ir à prova: ele não substitui a conclusão.';

/**
 * Três pontos que a leitura da fase zero decide e que as bancadas de 12/12/2026 mostraram faltando nos leitores com
 * qualquer número de skills: as condições do processo (segredo de justiça), os requisitos da tutela separados, e a
 * posição sobre cada tese e cada ataque, com o fato sem documento marcado como fato a provar. O quarto ponto
 * prende o rótulo do fato à fonte: leitores marcavam CONFIRMADA ou INCONTROVERSA o que só vinha do resumo do caso.
 */
const DESPACHO_O_QUE_A_LEITURA_DECIDE = [
  'Quatro pontos que a sua leitura decide e não deixa para depois:',
  '1. Condições do processo: diga se o caso corre ou deve correr em segredo de justiça (família, criança e adolescente, saúde, dado sigiloso, intimidade) e outras condições que mudam a forma da peça (prioridade de tramitação, gratuidade, intervenção do Ministério Público), cada uma com o fato e a folha que a justificam. Se nenhuma se aplica, diga isso em uma linha.',
  '2. Tutela de urgência: quando o caso pede tutela, separe os requisitos, cada um com a sua prova: a probabilidade do direito (o que nos autos o sustenta) e o perigo da demora (o dano concreto, com a data e o documento); diga também se a medida é reversível. Requisito sem prova é lacuna dita como lacuna, nunca preenchida pelo outro.',
  '3. Posição, não pergunta: para cada tese candidata e cada ataque da outra parte, tome posição (forte, possível ou fraca) com o fato e a folha que a decidem; não devolva uma defesa só como pergunta. Fato que nenhum documento mostra (data, duração, valor, índice) não se preenche por estimativa nem por conta: marque como fato a provar e diga qual documento o provaria.',
  '4. Rótulo pela fonte, não pela certeza: CONFIRMADO (ou CONFIRMADA) só para o fato que um documento dos autos ou da pasta mostra, com a folha; INCONTROVERSO só para o que a outra parte admitiu por escrito, com a folha da admissão. O que vem só do relato do cliente, do intake ou do resumo do caso é ALEGADO, por mais firme que pareça; diga qual documento o confirmaria. Na dúvida, o rótulo mais fraco.',
].join('\n');

/** Tamanho do despacho, para a medição da fase 2 (caracteres, linhas e tokens estimados a 4 por caractere). */
function medirDespacho(prompt) {
  const t = String(prompt || '');
  return { caracteres: t.length, linhas: t ? t.split('\n').length : 0, tokens_estimados: Math.ceil(t.length / 4) };
}
// <<< despachos:end

/**
 * O tamanho do que o redator lê antes de escrever, em bytes: o despacho e os arquivos que ele manda ler
 * antes do trabalho (no despacho antigo, a lista "Leia antes de trabalhar"; no enxuto, nenhum de instrução).
 */
function leituraDoRedator(prompt, arquivosDeLeitura = []) {
  const arquivos = (Array.isArray(arquivosDeLeitura) ? arquivosDeLeitura : []).map((a) => ({ caminho: a.caminho, bytes: bytesDoTexto(a.texto) }));
  const despacho = bytesDoTexto(prompt);
  return { despacho, arquivos, total: despacho + arquivos.reduce((n, a) => n + a.bytes, 0) };
}

export {
  NATIVOS_DE_PESQUISA, stepTrataDeDireito, DESPACHO_LEI_E_JURIS,
  despachoDaPesquisaJuridica,
  DESPACHO_ORDEM_DE_GRAVAR, DESPACHO_SO_LEITURA, PAPEIS_DESPACHADOS,
  despachoPersona, despachoLeituras, despachoSaida, despachoDoAgenteDoSquad, despachoDoNativo, despachoDoNativoNoLugarDoAgente,
  despachoDoDescritor, despachoDoSumario, despachoDoVerificadorDeCitacoes, DESPACHO_FORMATO_DO_VERIFICADOR, DESPACHO_FORMATO_DO_RETORNO_DO_VERIFICADOR, anexarAntesDoFormato, despachoDoVerificadorDePersuasao, dezLinhasDaTriagem,
  despachoDoRevisorDoSquad, despachoDoContraditor, DESPACHO_ATAQUES_DO_CONTRADITOR, medirDespacho,
  SECOES_DO_SABER, LIMITE_DO_SABER, saberDasSkills,
  TETO_DO_DESPACHO_DO_REDATOR, personaEmUmParagrafo, tarefaEmUmaLinha, oQueAPecaPrecisaTer, exigenciasQueMaisReprovam,
  linhasDoMapaDasProvas, tesesComAsProvas, caminhosCompactos, despachoDoRedator, soDecideEArmadilhas, leituraDoRedator, DESPACHO_MAPA_DAS_PROVAS, DESPACHO_O_QUE_A_LEITURA_DECIDE,
  TETO_DO_DESPACHO_DO_REVISOR, DESPACHO_FOLHA_NA_PROVA, FORMATO_DO_FIX_PONTUAL, correcaoPontual, correcaoAplicada, aplicarCorrecoesPontuais, fixParaORedator, criteriosComoRegua, despachoDoRevisorEnxuto,
};
