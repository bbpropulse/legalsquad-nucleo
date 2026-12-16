// O modelo e o esforço da sessão do Claude Code, quando dá para saber (F1 do plano "mais solto",
// 11/12/2026).
//
// Os agentes do squad herdam o modelo da sessão (`model: inherit`): Haiku ou esforço baixo derrubam o
// run inteiro, e o motor não avisava. Este bloco lê o que o processo enxerga, sem inventar, e diz de
// onde veio cada dado:
//
// - **transcrição da sessão**: o Claude Code passa aos processos que abre o `CLAUDE_CODE_SESSION_ID`,
//   e a transcrição da sessão mora em `<config>/projects/<pasta do projeto>/<id>.jsonl` (o mesmo
//   arquivo que os hooks recebem como `transcript_path`). Cada resposta do modelo grava ali o
//   `message.model` (o modelo que a API de fato usou) e, nas versões medidas (2.1.x), o `effort` da
//   resposta. É o dado mais confiável: é o que a sessão está usando agora, não o que foi configurado.
// - **ambiente**: `ANTHROPIC_MODEL` (o modelo pedido para a sessão) e `CLAUDE_EFFORT` (o esforço que o
//   Claude Code exporta aos processos filhos; visto em 2.1.335) ou `CLAUDE_CODE_EFFORT_LEVEL`.
// - **configuração**: `model` e `effortLevel` dos `settings.json` (local do projeto, projeto,
//   usuário). É o padrão configurado: o `/model` da conversa pode tê-lo trocado, e a fonte diz isso.
//
// A transcrição é formato interno do Claude Code, sem contrato: lida com tolerância, e o que não se
// lê vira "não deu para saber", com a instrução de perguntar ao profissional. Nunca lê o conteúdo das
// mensagens, só os dois campos.
//
// SINCRONIA: o bloco entre os marcadores é copiado VERBATIM para `scripts/squad-state.mjs` e
// `templates/scripts/squad-state.mjs` (`npm run sync:blocos`). Usa os módulos de `node:fs`,
// `node:path` e `node:os` importados fora do bloco em cada arquivo.
import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

// >>> modelo-sessao:begin
/** Quanto do fim da transcrição se lê (a última resposta do modelo está quase sempre no fim). */
const SESSAO_BYTES_DO_FIM = 512 * 1024;
/** Esforços que não servem para peça. */
const SESSAO_ESFORCO_FRACO = new Set(['low', 'baixo', 'minimal', 'none']);

/** `<config do Claude Code>`: `$CLAUDE_CONFIG_DIR` quando definido, senão `~/.claude`. */
function sessaoPastaDoClaude(env) {
  const c = env && typeof env.CLAUDE_CONFIG_DIR === 'string' ? env.CLAUDE_CONFIG_DIR.trim() : '';
  return c || join(homedir(), '.claude');
}

function sessaoJson(caminho) {
  try { return JSON.parse(readFileSync(caminho, 'utf-8')); } catch { return null; }
}

/** O fim de um arquivo, até `bytes`, como texto (a primeira linha, cortada no meio, é descartada). */
function sessaoFimDoArquivo(arquivo, bytes = SESSAO_BYTES_DO_FIM) {
  let fd = null;
  try {
    const tamanho = statSync(arquivo).size;
    const inicio = Math.max(0, tamanho - bytes);
    const buf = Buffer.alloc(tamanho - inicio);
    fd = openSync(arquivo, 'r');
    readSync(fd, buf, 0, buf.length, inicio);
    const texto = buf.toString('utf-8');
    return inicio > 0 ? texto.slice(texto.indexOf('\n') + 1) : texto;
  } catch {
    return '';
  } finally {
    if (fd !== null) try { closeSync(fd); } catch { /* já fechado */ }
  }
}

/**
 * A transcrição da sessão atual: `<config>/projects/<slug>/<CLAUDE_CODE_SESSION_ID>.jsonl`. O slug é o
 * da pasta em que a sessão começou, que pode não ser a pasta atual do shell: tenta a do `cwd` e, sem
 * ela, procura o arquivo em cada pasta de projeto (só existência, sem ler).
 */
function sessaoTranscricao(env, cwd) {
  const id = env && typeof env.CLAUDE_CODE_SESSION_ID === 'string' ? env.CLAUDE_CODE_SESSION_ID.trim() : '';
  if (!/^[A-Za-z0-9_-]{8,}$/.test(id)) return null;
  const projetos = join(sessaoPastaDoClaude(env), 'projects');
  const nome = `${id}.jsonl`;
  const direto = join(projetos, String(cwd || '').replace(/[^A-Za-z0-9]/g, '-'), nome);
  if (existsSync(direto)) return direto;
  let pastas;
  try { pastas = readdirSync(projetos); } catch { return null; }
  for (const p of pastas) {
    const f = join(projetos, p, nome);
    if (existsSync(f)) return f;
  }
  return null;
}

/** Da última resposta do modelo na transcrição: `{ modelo, esforco }` (cada um pode faltar). */
function sessaoDaTranscricao(arquivo) {
  const linhas = sessaoFimDoArquivo(arquivo).split('\n');
  const achado = { modelo: null, esforco: null };
  for (let i = linhas.length - 1; i >= 0 && !(achado.modelo && achado.esforco); i -= 1) {
    const l = linhas[i];
    if (!l || !l.includes('"assistant"')) continue;
    let e;
    try { e = JSON.parse(l); } catch { continue; }
    if (!e || e.type !== 'assistant') continue;
    const m = e.message && typeof e.message.model === 'string' ? e.message.model.trim() : '';
    if (!achado.modelo && m && !/^<.*>$/.test(m)) achado.modelo = m;
    if (!achado.esforco && typeof e.effort === 'string' && e.effort.trim()) achado.esforco = e.effort.trim();
  }
  return achado;
}

/** `model` e `effortLevel` configurados: local do projeto, projeto e usuário, nesta ordem. */
function sessaoConfigurada(env, cwd) {
  const arquivos = [];
  if (cwd) arquivos.push([join(cwd, '.claude', 'settings.local.json'), 'configuração local do projeto'], [join(cwd, '.claude', 'settings.json'), 'configuração do projeto']);
  arquivos.push([join(sessaoPastaDoClaude(env), 'settings.json'), 'configuração do usuário']);
  const r = { modelo: null, modelo_fonte: null, esforco: null, esforco_fonte: null };
  for (const [arq, fonte] of arquivos) {
    const j = sessaoJson(arq);
    if (!j || typeof j !== 'object') continue;
    if (!r.modelo && typeof j.model === 'string' && j.model.trim()) { r.modelo = j.model.trim(); r.modelo_fonte = fonte; }
    if (!r.esforco && typeof j.effortLevel === 'string' && j.effortLevel.trim()) { r.esforco = j.effortLevel.trim(); r.esforco_fonte = fonte; }
  }
  return r;
}

/**
 * Se o modelo e o esforço servem para peça: `true`, `false` ou `null` (não deu para saber). Haiku não
 * serve; esforço baixo não serve; Sonnet e Opus servem; nome que não se reconhece não é julgado.
 */
function sessaoAvaliar(modelo, esforco) {
  const m = String(modelo || '').toLowerCase();
  const e = String(esforco || '').toLowerCase();
  const problemas = [];
  if (/haiku/.test(m)) problemas.push(`o modelo é ${modelo}, rápido e barato, mas fraco para peça`);
  if (SESSAO_ESFORCO_FRACO.has(e)) problemas.push(`o esforço está em ${esforco}`);
  if (problemas.length) return { serve: false, problemas };
  const conhecido = /sonnet|opus/.test(m);
  if (!modelo) return { serve: null, problemas: [] };
  return { serve: conhecido ? true : null, problemas: [] };
}

/**
 * O modelo e o esforço da sessão, com a fonte de cada um e o aviso pronto: `{ modelo, modelo_fonte,
 * esforco, esforco_fonte, serve_para_peca, aviso }`. `serve_para_peca` é `null` quando não deu para
 * saber; o `aviso` então manda perguntar ao profissional.
 */
function modeloDaSessao({ env = process.env, cwd = process.cwd() } = {}) {
  const r = { modelo: null, modelo_fonte: null, esforco: null, esforco_fonte: null };
  const transcricao = sessaoTranscricao(env, cwd);
  if (transcricao) {
    const t = sessaoDaTranscricao(transcricao);
    if (t.modelo) { r.modelo = t.modelo; r.modelo_fonte = 'transcrição desta sessão (a última resposta do modelo)'; }
    if (t.esforco) { r.esforco = t.esforco; r.esforco_fonte = 'transcrição desta sessão (a última resposta do modelo)'; }
  }
  const amb = (k) => (env && typeof env[k] === 'string' && env[k].trim() ? env[k].trim() : null);
  if (!r.modelo && amb('ANTHROPIC_MODEL')) { r.modelo = amb('ANTHROPIC_MODEL'); r.modelo_fonte = 'variável ANTHROPIC_MODEL'; }
  for (const k of ['CLAUDE_EFFORT', 'CLAUDE_CODE_EFFORT_LEVEL']) {
    if (!r.esforco && amb(k)) { r.esforco = amb(k); r.esforco_fonte = `variável ${k}`; }
  }
  if (!r.modelo || !r.esforco) {
    const c = sessaoConfigurada(env, cwd);
    if (!r.modelo && c.modelo) { r.modelo = c.modelo; r.modelo_fonte = `${c.modelo_fonte} (o padrão; o /model da conversa pode tê-lo trocado)`; }
    if (!r.esforco && c.esforco) { r.esforco = c.esforco; r.esforco_fonte = `${c.esforco_fonte} (o padrão; o /effort da conversa pode tê-lo trocado)`; }
  }
  const a = sessaoAvaliar(r.modelo, r.esforco);
  let aviso = null;
  if (a.serve === false) aviso = `Para peça, ${a.problemas.join(' e ')}: os agentes do squad herdam o modelo da sessão, e a peça sai pior. Recomende Sonnet ou Opus com esforço médio ou alto (no Claude Code, /model e /effort) antes de começar; se o profissional quiser seguir assim, siga.`;
  else if (a.serve === null) aviso = r.modelo ? `Não reconheço o modelo ${r.modelo}: pergunte ao profissional se é Sonnet ou Opus antes de uma peça (os agentes herdam o modelo da sessão).` : 'Não deu para saber o modelo desta sessão: antes de uma peça, pergunte ao profissional qual modelo e esforço ele usa (no Claude Code, /model e /effort mostram); Haiku ou esforço baixo derrubam a peça, porque os agentes herdam o modelo da sessão.';
  return { ...r, serve_para_peca: a.serve, aviso };
}
// <<< modelo-sessao:end

export { modeloDaSessao, sessaoAvaliar, sessaoDaTranscricao, sessaoTranscricao };
