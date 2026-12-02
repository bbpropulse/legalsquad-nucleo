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
  // Medido em 19/11/2026 (Sandra, 0.9.137): o despacho listava o trecho duas vezes, o verificador copiava
  // as duas súmulas no título, o cartório recusava (uma fonte não atesta duas), e o laço não saía.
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
  const ENDERECO = /^(?:\*\*)?(?:excelent[íi]ssim|egr[ée]gi|colend|ilustr[íi]ssim|meritíssim)/i;
  const QUALIFICACAO = /\b(?:inscrit[oa]s? no (?:cpf|cnpj)|portador[a]? d[oa] rg|por (?:seus?|sua) advogad|vem,? respeitosamente|vêm,? respeitosamente|nos autos d[oa])\b/i;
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
  for (const b of blocos) {
    if (saida.length >= limite) break;
    const texto = b.texto.replace(/\s+/g, ' ').trim();
    if (!comecou) {
      if (b.titulo && !ENDERECO.test(texto)) comecou = true;
      else if (ENDERECO.test(texto) || QUALIFICACAO.test(texto)) continue;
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
function despachoDoRevisorDoSquad({ marca, code, run, stepId, stepNome, persona = {}, leituras = {}, entrada, outrasEntradas = [], rubrica = null, despachoDoCodigo = '', saida, fixesAnteriores = [] } = {}) {
  return [
    marca,
    despachoPersona(persona),
    `Papel neste run: revisor, no step ${stepId}${stepNome ? ` (${stepNome})` : ''} do squad ${code}, run ${run}, em contexto fresco: quem redigiu não julga.`,
    despachoLeituras(leituras),
    entrada ? `A minuta a revisar (caminho resolvido pelo código): ${entrada}` : '',
    despachoLista('Também na entrada:', outrasEntradas),
    rubrica ? `A rubrica da meta, pública no squad: ${rubrica}` : '',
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

/** Tamanho do despacho, para a medição da fase 2 (caracteres, linhas e tokens estimados a 4 por caractere). */
function medirDespacho(prompt) {
  const t = String(prompt || '');
  return { caracteres: t.length, linhas: t ? t.split('\n').length : 0, tokens_estimados: Math.ceil(t.length / 4) };
}
// <<< despachos:end

export {
  NATIVOS_DE_PESQUISA, stepTrataDeDireito, DESPACHO_LEI_E_JURIS,
  despachoDaPesquisaJuridica,
  DESPACHO_ORDEM_DE_GRAVAR, DESPACHO_SO_LEITURA, PAPEIS_DESPACHADOS,
  despachoPersona, despachoLeituras, despachoSaida, despachoDoAgenteDoSquad, despachoDoNativo, despachoDoNativoNoLugarDoAgente,
  despachoDoDescritor, despachoDoSumario, despachoDoVerificadorDeCitacoes, despachoDoVerificadorDePersuasao, dezLinhasDaTriagem,
  despachoDoRevisorDoSquad, despachoDoContraditor, DESPACHO_ATAQUES_DO_CONTRADITOR, medirDespacho,
};
