#!/usr/bin/env node

import { parseArgs } from 'node:util';
import { dashboard } from '../src/dashboard.js';
import { dirname, join, resolve } from 'node:path';
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { init } from '../src/init.js';
import { perfilCli } from '../src/perfil.js';
import { raizDoProjeto } from '../src/fs-utils.js';
import { installGlobal } from '../src/install-global.js';
import { update } from '../src/update.js';
import { skillsCli } from '../src/skills-cli.js';
import { agentsCli } from '../src/agents-cli.js';
import { listRuns, printRuns } from '../src/runs.js';
import {
  auditSkillsProject,
  checkSkillsProject,
  contractSkillsProject,
  indexSkillsProject,
} from '../src/skill-catalog-cli.js';
import { skillRuntimeCli } from '../src/skill-runtime-cli.js';
import { skillSearchCli } from '../src/skill-search.js';
import { skillDetailCli } from '../src/skill-detail.js';
import { acervoSearchCli } from '../src/acervo-search.js';
import { acervoCli } from '../src/acervo-cli.js';
import { refCli } from '../src/ref-cliente.js';
import { diagnosticoCli } from '../src/diagnostico.js';
import { ativarCli } from '../src/acervo-ativar.js';
import { capturaCli } from '../src/captura-cli.js';
import { reuniaoCli } from '../src/reuniao/cli.js';
import { checkSquad } from '../src/squad-check.js';
import { compilarSquadCli } from '../src/squad-compile.js';
import { squadModeloCli } from '../src/squad-modelo.js';
import { squadsCli } from '../src/squads-lista.js';
import { semearEvals, squadsSemEvals } from '../src/eval-init.js';
import { chefeCli } from '../src/chefe-briefing.js';
import { registrarExecucao, ritualCli } from '../src/chefe-ritual.js';
import { memoriaCli } from '../src/chefe-memoria.js';
import { contribuirCli } from '../src/contribuicao.js';
import { comandoDispara, dispararVerificacaoDoIndice } from '../src/indice-automatico.js';
import { agentesCli } from '../src/monitor-agentes.js';

const HELP = `
  legalsquad: multi-agent orchestration for Claude Code

  Usage:
    npx legalsquad init                    Initialize LegalSquad (in this folder)
    npx legalsquad init --skip-deps        Initialize without installing dependencies
    npx legalsquad init --perfil rapido    Initialize with a project profile (rapido | equilibrado | completo):
                                           the ceiling of verification every run pays; the run's rhythm is asked at intake
    npx legalsquad init --uf PE,MG --regulador receita   Também grava as UFs e os órgãos reguladores (camadas do índice
                                           do servidor de referência); sem as flags, o onboarding pergunta
    npx legalsquad install-global          Install for ALL Claude conversations (~/.claude)
    npx legalsquad update                  Update LegalSquad core, the library packs and the reference index
    npx legalsquad update --todos          Atualiza TODOS os projetos LegalSquad desta máquina (a lista de ~/.legalsquad/projetos.json, mais os achados nas conversas do Claude Code); o install-global faz o mesmo
                                           (--sem-pacotes / --sem-indice skip the packs / the index)
    npx legalsquad perfil [nome]           Show or set this project's profile (kept by update)
    npx legalsquad install <name>          Install a skill
    npx legalsquad uninstall <name>        Remove a skill
    npx legalsquad update <name>           Update a specific skill
    npx legalsquad skills                  List installed skills
    npx legalsquad agents                  List installed agents
    npx legalsquad agents install <name>   Install a predefined agent
    npx legalsquad agents remove <name>    Remove an agent
    npx legalsquad agents update           Update all agents
    npx legalsquad agentes [--squad <code>] [--todos] [--json]   Painel dos subagentes do run aberto: papel, tempo
                                           (e o tempo esperado do papel), chamadas, última escrita e
                                           situação (trabalhando, lento, parado, caiu; --todos inclui
                                           os que terminaram). O registro vem dos hooks do monitor.
    npx legalsquad indexar-skills          Regenerate skills/_index.yaml
    npx legalsquad contract-skills         Apply the v5 operational contract + reindex
    npx legalsquad check-skills            Validate skill catalogue and graph
    npx legalsquad audit-skills            Audit skill contracts and evidence maturity
    npx legalsquad audit-skills --skill <id>   Same audit, ONLY for the given skill(s) (repeatable):
                                           what the Architect runs for a skill a squad just created
    npx legalsquad search-skills <query>   Return a compact, ranked skill + best-practice shortlist
    npx legalsquad detail-skill <id>       Inspect ONE skill's structure, triggers and legal substance
                                           (--secao "<título>" reads one section; shows local usage stats)
    npx legalsquad search-skills ... --delivery-type <t> --risk <r>   Filter the shortlist by metadata
    npx legalsquad search-acervo <query>   Return a compact, ranked acervo shortlist (--tribunal <sigla>: the case court right after the superior courts)
    npx legalsquad captura <file|URL>      Watch video + transcribe audio (local by default)
    npx legalsquad reuniao                 Gravar e transcrever uma reunião (microfone + som do computador), local e cifrado
    npx legalsquad captura setup           Install on-use deps (ffmpeg/yt-dlp/faster-whisper)
    npx legalsquad resolve-skills <id...>  Enforce runtime lifecycle/evidence gates
    npx legalsquad check-squad <code>      Validate a squad's structure, rubric and eval harness
    npx legalsquad compilar-squad <code>   Compila _build/design.yaml nos arquivos mecânicos do squad
                                           (squad.yaml, party, pipeline, frontmatters, esqueletos com marcadores;
                                           --prosa <arquivo> preenche os marcadores; --extrair-prosa <arquivo> faz o inverso)
    npx legalsquad squads [--area <área>]  Lista os squads desta pasta com a área de origem de cada um
                                           (--area separa os da área do caso dos de outra área; --json para o chefe)
    npx legalsquad squad-modelo [--maturidade V1|V2|V3]   Lista os squads-modelo de squads/_modelos/ (prontos, curados), com a versão de cada um
    npx legalsquad squad-modelo <id> --code <code>   Cria squads/<code>/ a partir do modelo, em segundos
    npx legalsquad squad-modelo --para "<peça identificada>" [--area <área>] [--criar] [--reusar] [--identificacao '<json>'] [--caso <pasta>]   Escolhe o modelo pela peça que o chefe identificou (--identificacao grava peça, polo, fase e último ato no squad criado; --caso liga os autos por referência)
                                           (gatilhos do modelo.yaml; --criar já cria o squad; --json para o chefe)
    npx legalsquad squad-modelo --para "<peça identificada>" --criar --modelo <id>   Cria pelo modelo que o chefe confirmou pelo sentido entre os candidatos_para_o_chefe (mesmas validações e a mesma ficha da equipe; a troca fica registrada no squad)
    npx legalsquad squad-modelo --equipe <code> [--json]   A ficha da equipe do squad criado do modelo: quem trabalha e o papel de cada um, o caminho do trabalho com as paradas, as conferências, os especialistas, as calculadoras, a versão do modelo e o ritmo recomendado
    npx legalsquad squad-modelo --equipe <code> --decisao aprovar|ajustar --resposta "<literal>"   Grava a resposta do profissional à ficha (squads/<code>/_build/aprovacao-equipe.json), com a hora
    npx legalsquad squad-modelo --descartar <code>   Desfaz o --criar que o profissional recusou: apaga o squad recém-criado do modelo, só se ninguém o usou nem mexeu
    npx legalsquad squad-modelo --atualizar <code>   Recompila o squad do modelo de origem na versão nova (o update avisa quando há), preservando caso.json, identificacao.json, output/ e a memória
    npx legalsquad squad-modelo --derivar <modelo> --area <área> --id <novo-id> [--peca <peca>]
                                           Deriva o ESQUELETO de um modelo curado para outra área (curadoria):
                                           troca área/peça, marca as skills a conferir e deixa a prosa para o Build
    npx legalsquad squad-modelo --salvar <squad> [--previa] [--rotulo "<nome>"] [--substituir '<json>'] [--levar todos|'[n,...]'] [--forcar] [--aceitar-achados]   Guarda o squad como modelo do ESCRITÓRIO: só a diferença sobre o modelo da área (ou o squad inteiro, se não nasceu de um), sem dado do caso; --previa mostra o que iria sem gravar; --dispensar anota o "não" à oferta
    npx legalsquad squad-modelo --listar | --apagar <id> | --restaurar <id> | --renomear <id> --rotulo "<nome>" | --procurar   Modelos do escritório: listar, tirar (vai para a lixeira), trazer de volta, renomear, achar nas pastas ao lado
    npx legalsquad squad-modelo --exportar todos|<id>,<id> [--arquivo <x>.lsmodelos.json] [--forcar]   Leva os modelos do escritório (esc-*) num arquivo, para outra pasta ou máquina
    npx legalsquad squad-modelo --importar <arquivo|pasta de outro projeto> [--so <id>,<id>] [--previa] [--forcar|--como-novo]   Traz os modelos do escritório para esta pasta (confere e recria antes de gravar; tudo ou nada)
    npx legalsquad squad-modelo --extrair <squad> --id <id>   Vira um squad construído em modelo (curadoria)
    npx legalsquad squad-modelo --testar   Confere os pedidos_exemplo/pedidos_fora de cada modelo contra a escolha real (curadoria)
    npx legalsquad squad-modelo --fila [--area <área>]   Fila de revisão do dono: os modelos V1 e V2 por área, com a data, o que falta para a próxima versão e a nota do último run
    npx legalsquad squad-modelo --piso <id|pasta|todos>   Piso automático antes de publicar como V1: compila numa pasta temporária e roda todas as conferências por código
    npx legalsquad eval-init [code]        Semeia o harness de eval (scores.md + caso-ouro) nos
                                           squads que ainda não o têm. Sem <code>, faz em todos.
                                           A rubrica vem do squad.yaml; o input fictício fica
                                           marcado [PREENCHER], porque é trabalho humano.
    npx legalsquad ativar <licenca>        Activate your license and sync the licensed areas
    npx legalsquad acervo status           Show the machine depósito (~/.legalsquad/acervo), its freshness, and this project's link
    npx legalsquad acervo sync             Download/update the areas into the machine depósito, then link this project (hard links)
    npx legalsquad acervo ligar            Link this project to the depósito without network (after a sync elsewhere)
    npx legalsquad acervo areas [<área>…]  List the areas in the depósito, or choose which ones this project links (--todas: all)
    npx legalsquad acervo tribunais [<sigla>…]  List the regional court packs (acervo.regional-*), or choose which ones this project links (--uf PE --justica estadual,federal,trabalho; --todos; --nenhum)
    npx legalsquad acervo ufs [<UF>…]      As UFs cujas camadas do índice do servidor de referência esta pasta pede (--todas; --nenhum)
    npx legalsquad acervo reguladores [<sigla>…]  Os órgãos reguladores cujas normas entram no índice local (receita, anvisa…; --todos; --nenhum)
    npx legalsquad ref resolver "<citação>"   Servidor de referência: id canônico, selo, situação e as linhas do dispositivo
                                           (índice local primeiro, sem servidor e sem modelo; o que ele não fecha, o servidor confere)
    npx legalsquad ref trecho <id|arquivo> --termos "a, b"  Os trechos do acórdão (id da Legis ou inteiro teor baixado em fontes/) que tratam do tema, com a peça (voto, relatório, ementa) e o texto literal
    npx legalsquad ref ler <id>            O texto conferido: artigo (id#art-N) pelo servidor com assinatura e hash do diploma do índice; documento pelo hash do índice; acórdão em peças (id#ementa, id#relatorio, id#voto-1; --inteiro para tudo)
    npx legalsquad ref buscar "<tema>" [--area <área>] [--tribunal <sigla>] [--tipo <tipo>] [--uf <UF>] [--vigente] [--limit N] [--so-local]
                                           Busca única: legislação e jurisprudência, duas listas, uma linha por item (id, selo, vigência, URL oficial)
    npx legalsquad ref jurisprudencia "<tema>" [--tribunal <sigla>] [--tipo <tipo>] [--area <área>] [--desde AAAA-MM-DD]
                                           A mesma busca, só a lista de jurisprudência (ela mora no mesmo índice)
    npx legalsquad ref vinculos <id>       O que altera, interpreta ou controla o dispositivo (alerta de controle concentrado)
    npx legalsquad ref mapa <área>         O mapa da área, gerado do índice, em poucos KB (lido uma vez no início)
    npx legalsquad ref prebuscar <área>    Pré-busca do intake: os textos de súmulas e temas centrais da área descem para o cache
    npx legalsquad ref revalidar <run>     Conferência de véspera: o que mudou no servidor desde a conferência do run
    npx legalsquad ref sync | ref estado   Sincroniza o índice COMPLETO (todas as camadas, nacional primeiro; incremental, retomável, nunca deixa o índice vazio) ou mostra o que a máquina tem: camada, versão, defasagem e se está completo (--sem-rede; --camadas só limita, para teste)
                                           Uma vez por dia, qualquer comando verifica em segundo plano se há versão nova e baixa só o que mudou.
                                           Desligar: LEGALSQUAD_INDICE_AUTO=0 ou "indice_automatico": false em _legalsquad/config/acervo.json
    npx legalsquad ref camadas             As camadas que o servidor publica (UF, TRF, TRT, reguladores) e as que esta máquina já tem
    npx legalsquad ref conferir --entrada <json> [--saida <json>]   O lote do Citation Gate (uma requisição com todas as citações)
    npx legalsquad diagnostico             What this machine can do: node/npm, PATH, engine registry, shortcut, depósito,
                                           hard links and read-only enforcement on this volume (--json to paste in support)
    npx legalsquad dashboard              Abre o escritório virtual no navegador (servidor Node local)
                                           --no-open: só servidor; --port 5173: porta preferida
    npx legalsquad runs [squad-name]       View execution history
    npx legalsquad contribuir [--json]     Envia a ESTRUTURA dos squads criados ou mudados aqui (nunca dado de caso, nunca o
                                           nome do aluno ou do escritório) à caixa de entrada privada da comunidade, depois
                                           da varredura de dado do caso; squad com possível dado de caso não sobe.
                                           --previa: mostra, por squad, o que subiria (arquivos, tamanho) e os
                                           achados da varredura, sem enviar e sem gravar nada.
                                           --fundo: em segundo plano. Desligar: LEGALSQUAD_CONTRIBUIR=0 ou
                                           "contribuir": false em _legalsquad/config/acervo.json
    npx legalsquad chefe [--briefing]      Morning briefing from the squad chief: today's
                                           deadlines + recent intimações + portfolio summary
    npx legalsquad chefe --json            Same aggregate as raw JSON (for automation)
    npx legalsquad chefe --agendar         Show what it takes to schedule the ritual: the exact
                                           command, the honest trade-off of each option, and a
                                           ready-to-paste snippet. Writes NOTHING.
                                           (--hora HH:MM changes the time; default 08:00)
    npx legalsquad chefe --agendar --aplicar
                                           Your explicit yes: writes the macOS LaunchAgent and
                                           stops there. Running \`launchctl load\` stays yours.
                                           Idempotent: running it twice never duplicates.
    npx legalsquad chefe --status          Is a ritual scheduled, and when did it last run?
    npx legalsquad memoria                 What the chief remembers about THIS office
                                           (--tipo perfil|preferencia|decisao|licao, --json)
    npx legalsquad memoria add --tipo <t> --titulo "…" --corpo "…"
                                           Record one fact. Client-identifying data is
                                           REFUSED (LGPD); record the fact, not the datum.

  Learn more: https://github.com/bbpropulse/legalsquad-nucleo
  `;

const { positionals, values } = parseArgs({
  allowPositionals: true,
  strict: false,
  options: {
    'skip-deps': { type: 'boolean' },
    'sem-indice': { type: 'boolean' },
    'sem-pacotes': { type: 'boolean' },
    'sem-projetos': { type: 'boolean' },
    'no-open': { type: 'boolean' },
    port: { type: 'string' },
    force: { type: 'boolean' },
    forcar: { type: 'boolean' },
    prosa: { type: 'string' },
    'extrair-prosa': { type: 'string' },
    extrair: { type: 'string' },
    salvar: { type: 'string' },
    exportar: { type: 'string' },
    importar: { type: 'string' },
    arquivo: { type: 'string' },
    gatilhos: { type: 'string' },
    pedidos: { type: 'string' },
    'aceitar-achados': { type: 'boolean' },
    // Contribuição à comunidade: em segundo plano, e a passada sem saída que ele dispara.
    fundo: { type: 'boolean' },
    silencioso: { type: 'boolean' },
    // Modelo do escritório: prévia sem gravar (a oferta do runner), dispensa da oferta, gestão.
    previa: { type: 'boolean' },
    dispensar: { type: 'boolean' },
    listar: { type: 'boolean' },
    apagar: { type: 'string' },
    renomear: { type: 'string' },
    rotulo: { type: 'string' },
    substituir: { type: 'string' },
    'como-novo': { type: 'boolean' },
    levar: { type: 'string' },
    so: { type: 'string' },
    restaurar: { type: 'string' },
    procurar: { type: 'boolean' },
    derivar: { type: 'string' },
    para: { type: 'string' },
    criar: { type: 'boolean' },
    // A escolha do chefe entre os candidatos_para_o_chefe do seletor (`--para ... --criar --modelo <id>`).
    modelo: { type: 'string' },
    reusar: { type: 'boolean' },
    'fase-confirmada': { type: 'boolean' },
    novo: { type: 'boolean' },
    descartar: { type: 'string' },
    // A ficha da equipe do squad criado de modelo e a resposta do profissional a ela.
    equipe: { type: 'string' },
    decisao: { type: 'string' },
    resposta: { type: 'string' },
    atualizar: { type: 'string' },
    identificacao: { type: 'string' },
    caso: { type: 'string' },
    testar: { type: 'boolean' },
    // Squads-modelo em volume: a versão (V1, V2, V3), a fila de revisão do dono e o piso automático.
    maturidade: { type: 'string' },
    fila: { type: 'boolean' },
    piso: { type: 'string' },
    code: { type: 'string' },
    id: { type: 'string' },
    nome: { type: 'string' },
    descricao: { type: 'string' },
    peca: { type: 'string' },
    polo: { type: 'string' },
    yes: { type: 'boolean' },
    lang: { type: 'string' },
    perfil: { type: 'string' },
    ide: { type: 'string' },
    supervised: { type: 'boolean' },
    selection: { type: 'boolean' },
    'explicit-selection': { type: 'boolean' },
    query: { type: 'string' },
    limit: { type: 'string' },
    'include-preview': { type: 'boolean' },
    area: { type: 'string' },
    secao: { type: 'string' },
    'delivery-type': { type: 'string' },
    risk: { type: 'string' },
    'quality-profile': { type: 'string' },
    'include-quarantined': { type: 'boolean' },
    json: { type: 'boolean' },
    version: { type: 'boolean', short: 'v' },
    briefing: { type: 'boolean' },
    // Rituais agendados do chefe (MIKE-CHEFE §6). `agendar` PROPÕE e `aplicar`
    // é o "sim" que autoriza a única escrita — agendar rotina é decisão M3.
    agendar: { type: 'boolean' },
    aplicar: { type: 'boolean' },
    status: { type: 'boolean' },
    hora: { type: 'string' },
    tipo: { type: 'string' },
    titulo: { type: 'string' },
    corpo: { type: 'string' },
    origem: { type: 'string' },
    'pilot-opt-in': { type: 'string', multiple: true },
    'pilot-fallback': { type: 'string', multiple: true },
    'squads-dir': { type: 'string' },
    // `acervo areas --todas`: volta a ligar todas as áreas do depósito.
    todas: { type: 'boolean' },
    // `acervo tribunais`: os regionais da jurisdição (`--uf PE --justica estadual,federal`), `--todos` ou `--nenhum`.
    todos: { type: 'boolean' },
    // `agentes --squad <code>`: o painel só do run aberto desse squad.
    squad: { type: 'string' },
    nenhum: { type: 'boolean' },
    uf: { type: 'string' },
    justica: { type: 'string' },
    // `search-acervo --tribunal tjpe`: o tribunal do caso, que vem logo depois dos superiores.
    tribunal: { type: 'string' },
    // audit-skills --skill <id> (repetível): audita só essas skills.
    skill: { type: 'string', multiple: true },
    // `ref ler <id> --filhos`, `ref conferir --entrada x.json --saida y.json`.
    filhos: { type: 'boolean' },
    // `ref ler <acórdão> --inteiro`: o texto inteiro (sem ele, o acórdão longo mostra a ementa e o mapa das peças).
    inteiro: { type: 'boolean' },
    // `ref trecho <id|arquivo> --termos "a, b" [--limit N]`: os trechos do acórdão que tratam do tema, com a peça.
    termos: { type: 'string' },
    // `init --regulador receita,anvisa` (a UF já tem `--uf`).
    regulador: { type: 'string' },
    entrada: { type: 'string' },
    saida: { type: 'string' },
    'sem-texto': { type: 'boolean' },
    // `ref buscar|jurisprudencia`: filtros da busca local.
    vigente: { type: 'boolean' },
    grupo: { type: 'string' },
    situacao: { type: 'string' },
    relator: { type: 'string' },
    desde: { type: 'string' },
    // Gravação de reunião (`legalsquad reuniao`).
    porta: { type: 'string' },
    transcricao: { type: 'string' },
    acompanhar: { type: 'string' },
    minimo: { type: 'string' },
    espera: { type: 'string' },
    preparar: { type: 'boolean' },
    instalar: { type: 'boolean' },
    'descartar-audio': { type: 'string' },
    'sem-rede': { type: 'boolean' },
    // `ref sync --camadas nacional,uf-PE` só limita (teste); sem ela o sync baixa TODAS as camadas publicadas.
    camadas: { type: 'string' },
    'so-local': { type: 'boolean' },
    // `ref sync --automatico`: a verificação diária em segundo plano (src/indice-automatico.js).
    automatico: { type: 'boolean' },
  },
});

const command = positionals[0];
const VERSAO = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'package.json'), 'utf8')).version;
if (values.version === true || command === 'version') {
  console.log(VERSAO);
  process.exit(0);
}
// Todo comando age sobre a casa mais próxima (a pasta atual ou uma acima), como
// o git: aberto o Claude Code em `Escritório/Processos/<caso>/`, a casa é o
// escritório. `init` e `install-global` ficam na pasta atual por definição.
// `LEGALSQUAD_RAIZ` fixa a raiz sem subir (hooks e testes que operam numa
// pasta que não é uma casa completa).
function mesmaPasta(a, b) {
  try {
    return realpathSync(a) === realpathSync(b);
  } catch {
    return a === b;
  }
}
const RAIZ_DA_PASTA_ATUAL = ['init', 'install-global'].includes(command)
  ? null
  : (process.env.LEGALSQUAD_RAIZ ? resolve(process.env.LEGALSQUAD_RAIZ) : raizDoProjeto(process.cwd()));
const cwd = RAIZ_DA_PASTA_ATUAL || process.cwd();
if (RAIZ_DA_PASTA_ATUAL && mesmaPasta(RAIZ_DA_PASTA_ATUAL, process.cwd()) === false) {
  // stderr: quem consome `--json` no stdout não pode ganhar uma linha a mais.
  console.error(`  ↑ raiz do projeto: ${RAIZ_DA_PASTA_ATUAL} (pasta acima da atual)`);
}

// `update --todos` e o passo 7 do `install-global` (0.9.152): a lista de projetos da máquina.
async function atualizarProjetosDaMaquina(opcoes) {
  const { atualizarTodos, resumoDaAtualizacao } = await import('../src/projetos-da-maquina.js');
  console.log('\n  🔄 Atualizando os projetos LegalSquad desta máquina...');
  const r = await atualizarTodos({ update, opcoes, aoAndar: (dir) => console.log(`     … ${dir}`) });
  const total = r.atualizados.length + r.pulados.length + r.falhas.length;
  if (!total && !r.ausentes.length) console.log('  Nenhum projeto LegalSquad nesta máquina ainda.');
  else console.log(`  Projetos: ${r.atualizados.length} atualizado(s)` + (r.pulados.length ? `, ${r.pulados.length} para depois` : '') + (r.falhas.length ? `, ${r.falhas.length} com falha` : ''));
  for (const l of resumoDaAtualizacao(r)) console.log(l);
  console.log('');
  return { success: r.falhas.length === 0, ...r };
}

// Command table: each entry returns a result; `checkSuccess` entries set a
// non-zero exit code when the handler reports { success: false }.
const commands = {
  dashboard: {
    run: () => dashboard(cwd, { port: values.port, open: !values['no-open'] }),
    checkSuccess: true,
  },
  init: {
    run: () => {
      // Casa acima: a regra do roteador diz que ela é a raiz. Não bloqueia (há
      // quem queira um projeto à parte), mas não pode acontecer em silêncio.
      const casaAcima = raizDoProjeto(dirname(cwd));
      if (casaAcima) console.log(`  ⚠️  a pasta acima já é um projeto LegalSquad (${casaAcima}); pelo desenho ela é a raiz (uma pasta por escritório, com os casos dentro). Preparar esta pasta cria um projeto separado dentro dela.`);
      return init(cwd, {
        skipDeps: values['skip-deps'] === true,
        perfil: typeof values.perfil === 'string' ? values.perfil : undefined,
        // Camadas do índice do servidor de referência (`--uf PE,MG`, `--regulador receita,anvisa`).
        ...(typeof values.uf === 'string' ? { ufs: values.uf } : {}),
        ...(typeof values.regulador === 'string' ? { reguladores: values.regulador } : {}),
        // Non-interactive (`--yes`) lets the /legalsquad skill auto-initialize the
        // current project folder without prompting — keeping every project's data local.
        ...(values.yes
          ? {
            _skipPrompts: true,
            _language: values.lang || 'Português (Brasil)',
            _ides: values.ide
              ? String(values.ide).split(',').map((s) => s.trim()).filter(Boolean)
              : ['claude-code'],
          }
          : {}),
      });
    },
  },
  'install-global': { run: () => installGlobal(values['sem-projetos'] ? { atualizarProjetos: false } : {}) },
  perfil: { run: () => perfilCli(positionals[1], cwd, { json: values.json === true }), checkSuccess: true },
  install: { run: () => skillsCli('install', positionals.slice(1), cwd), checkSuccess: true },
  uninstall: { run: () => skillsCli('remove', positionals.slice(1), cwd), checkSuccess: true },
  update: {
    run: () => {
      const target = positionals[1];
      // `update <name>` updates a single skill; bare `update` updates the core.
      const opcoes = { ...(values['sem-indice'] ? { indice: false } : {}), ...(values['sem-pacotes'] ? { pacotes: false } : {}) };
      // `update --todos` (0.9.152): todos os projetos LegalSquad desta máquina, de qualquer pasta.
      if (values.todos === true) return atualizarProjetosDaMaquina(opcoes);
      return target ? skillsCli('update-one', [target], cwd) : update(cwd, opcoes);
    },
    checkSuccess: true,
  },
  skills: { run: () => skillsCli(positionals[1], positionals.slice(2), cwd), checkSuccess: true },
  agents: { run: () => agentsCli(positionals[1], positionals.slice(2), cwd), checkSuccess: true },
  // Monitor de agentes (0.9.108): o painel que os hooks alimentam, sem modelo, a qualquer momento.
  agentes: { run: () => agentesCli(cwd, { squad: values.squad, json: values.json === true, todos: values.todos === true }), checkSuccess: true },
  'indexar-skills': { run: () => indexSkillsProject(cwd), checkSuccess: true },
  'contract-skills': {
    run: () => contractSkillsProject(cwd, { force: values.force === true }),
    checkSuccess: true,
  },
  'check-skills': { run: () => checkSkillsProject(cwd), checkSuccess: true },
  // Gate mecânico de squad: o que o build.prompt.md descreve como
  // "Filesystem Validation" verificado por código, com exit code utilizável.
  'eval-init': {
    run: () => {
      const squadsDir = values['squads-dir'] || join(cwd, 'squads');
      const alvos = positionals[1] ? [positionals[1]] : squadsSemEvals(squadsDir);
      if (!alvos.length) {
        console.log('\n  Todos os squads já têm o harness de eval (scores.md + ao menos um caso).\n');
        return { success: true };
      }
      let pendentes = 0;
      for (const nome of alvos) {
        try {
          const r = semearEvals(join(squadsDir, nome));
          pendentes += r.pendentes;
          const feito = r.criados.length ? r.criados.map((c) => `+ ${c}`).join(', ') : 'nada a criar';
          console.log(`  ${r.code}: ${feito}${r.jaExistiam.length ? ` (já existia: ${r.jaExistiam.join(', ')})` : ''}`);
        } catch (e) {
          console.error(`  ${nome}: ${e.message}`);
          return { success: false };
        }
      }
      if (pendentes) {
        console.log(`\n  ⚠️  ${pendentes} marcador(es) [PREENCHER] nos casos-ouro. O \`check-squad\` passa a`);
        console.log('     aceitar o squad, mas a avaliação só vale quando o input fictício for escrito:');
        console.log('     é trabalho humano, e caso-ouro com fato inventado por máquina não mede nada.\n');
      }
      return { success: true };
    },
  },
  'check-squad': {
    run: () => {
      const alvo = positionals[1];
      if (!alvo) {
        console.error('Uso: npx legalsquad check-squad <code> [--squads-dir <dir>]');
        return { success: false };
      }
      const squadsDir = values['squads-dir'] || join(cwd, 'squads');
      const r = checkSquad(alvo, { squadsDir });

      const erros = r.issues.filter((i) => i.severity === 'error');
      const avisos = r.issues.filter((i) => i.severity === 'warn');

      console.log(`Squad: ${r.squad}`);
      for (const i of erros) console.log(`  ✖ [${i.code}] ${i.detail}`);
      for (const i of avisos) console.log(`  ⚠ [${i.code}] ${i.detail}`);
      console.log(
        r.ok
          ? `  ✓ estrutura íntegra${avisos.length ? ` (${avisos.length} aviso(s))` : ''}`
          : `  ${erros.length} erro(s); corrija antes de rodar o squad`
      );

      return { success: r.ok };
    },
    checkSuccess: true,
  },
  'compilar-squad': {
    run: () => compilarSquadCli(positionals[1], cwd, values),
    checkSuccess: true,
  },
  'squad-modelo': {
    run: () => squadModeloCli(positionals[1], cwd, values),
    checkSuccess: true,
  },
  // Envio da estrutura dos squads à caixa de entrada da comunidade (src/contribuicao.js). Nunca
  // falha para quem chama: o runner o roda no fim do run aprovado.
  contribuir: {
    run: () => contribuirCli(cwd, values),
  },
  squads: {
    run: () => squadsCli(cwd, values),
    checkSuccess: true,
  },
  'audit-skills': { run: () => auditSkillsProject(cwd, { skills: values.skill || [] }), checkSuccess: true },
  'search-skills': {
    run: () => skillSearchCli(values.query || positionals.slice(1).join(' '), cwd, values),
    checkSuccess: true,
  },
  'detail-skill': {
    run: () => skillDetailCli(positionals[1] || '', cwd, values),
    checkSuccess: true,
  },
  'search-acervo': {
    run: () => acervoSearchCli(values.query || positionals.slice(1).join(' '), cwd, values),
    checkSuccess: true,
  },
  // Forward the raw argv tail (not parseArgs output) so engine flags like
  // --sigiloso / --start / --transcribe survive intact.
  // Gravação de reunião: microfone e som do computador, cifrados e transcritos localmente; abre no navegador.
  reuniao: {
    run: () => reuniaoCli(positionals.slice(1), values),
    checkSuccess: true,
  },
  captura: {
    run: () => capturaCli(process.argv.slice(3)),
    checkSuccess: true,
  },
  'resolve-skills': {
    run: () => skillRuntimeCli(positionals.slice(1), cwd, values),
    checkSuccess: true,
  },
  diagnostico: {
    run: () => diagnosticoCli(cwd, { json: values.json === true }),
  },
  acervo: {
    run: () => acervoCli(positionals[1] || 'status', cwd, { ...values, positionais: positionals.slice(2) }),
    checkSuccess: true,
  },
  // Servidor de referência (fase 2 do plano): resolver, ler, buscar, vínculos, mapa, revalidar, conferir.
  ref: {
    run: () => refCli(positionals[1] || 'estado', cwd, { ...values, positionais: positionals.slice(2) }),
    checkSuccess: true,
  },
  ativar: {
    run: () => ativarCli(positionals[1] || '', cwd, values),
    checkSuccess: true,
  },
  runs: {
    run: async () => {
      const runs = await listRuns(positionals[1] || null, cwd);
      printRuns(runs);
    },
  },
  // Ritual matinal do chefe (persona default do runner: Mike, 🎩): encadeia os
  // scripts orchestra DO PROJETO e reapresenta o agregado na voz do chefe.
  // `--briefing` é o único modo hoje, logo é o default quando nada é passado;
  // `--json` emite o agregado cru para a rotina agendada do usuário consumir
  // (o agendamento em si é decisão do usuário, nunca registrado por nós).
  chefe: {
    // `--briefing` segue aceito no parse e no usage (compat de CLI), mas não é
    // encaminhado: é o único modo e o chefeCli não o lê — hoje é redundante.
    run: async () => {
      // Rituais agendados (MIKE-CHEFE §6). `--agendar` e `--status` saem antes
      // do briefing: são o metanível (quando o ritual roda), não o ritual.
      if (values.agendar === true || values.aplicar === true || values.status === true) {
        return ritualCli(cwd, {
          agendar: values.agendar === true,
          aplicar: values.aplicar === true,
          status: values.status === true,
          hora: values.hora || undefined,
        });
      }
      const resultado = await chefeCli(cwd, { json: values.json === true });
      // O marcador é gravado AQUI, e não dentro do chefeCli, para o
      // `chefe-briefing.js` seguir puro em relação ao ritual: ele produz o
      // briefing, e quem contabiliza a execução é o comando. Só timestamp e
      // status entram (nunca conteúdo — ver `registrarExecucao`), e a falha ao
      // gravar nunca derruba um briefing que deu certo.
      registrarExecucao(cwd, {
        sucesso: resultado?.success === true,
        modo: values.json === true ? 'json' : 'briefing',
      });
      return resultado;
    },
    checkSuccess: true,
  },
  // Memória do chefe (MIKE-CHEFE §6). Porta ESTRUTURADA para o que o chefe
  // aprendeu sobre o escritório — sem ela, ele grava Markdown à mão e o índice
  // apodrece. `add` passa por `escrever()`, que RECUSA dado identificável de
  // cliente (LGPD); a mesma régua do hook `.claude/hooks/guarda-memoria.mjs`,
  // agora também no caminho de código.
  memoria: {
    run: () => memoriaCli(cwd, positionals[1], {
      tipo: values.tipo,
      titulo: values.titulo,
      corpo: values.corpo,
      origem: values.origem,
      json: values.json === true,
    }),
    checkSuccess: true,
  },
};

const entry = commands[command];

// `<subcomando> --help` mostra a ajuda daquele subcomando: o `search-skills --help` respondia
// BUSCA_SKILLS:BLOQUEADA e o `resolve-skills --help`, RUNTIME_SKILLS:BLOCKED (achado 9 do run de
// 01/10/2026). Vem das linhas do próprio HELP; a `captura` tem ajuda própria.
function ajudaDoSubcomando(nome, texto = HELP) {
  const linhas = texto.split('\n');
  const out = [];
  let dentro = false;
  for (const l of linhas) {
    if (/^\s+npx legalsquad /.test(l)) dentro = l.trim().split(/\s+/)[2] === nome;
    else if (!/^\s{20,}\S/.test(l)) dentro = false;
    if (dentro) out.push(l);
  }
  return out.length ? `\n${out.join('\n')}\n` : null;
}

if (entry && command !== 'captura' && (values.help === true || values.h === true)) {
  console.log(ajudaDoSubcomando(command) || HELP);
} else if (entry) {
  const result = await entry.run();
  if (entry.checkSuccess && result && !result.success) process.exitCode = 1;
  // Uma vez por dia, em segundo plano: o índice de lei e jurisprudência se atualiza sozinho.
  if (comandoDispara(command, positionals[1])) dispararVerificacaoDoIndice(cwd);
} else {
  console.log(HELP);
  if (command) process.exitCode = 1;
}
