// Verificação diária do índice do servidor de referência, sem ninguém pedir.
//
// O sync já é incremental, mas só rodava quando alguém chamava `update`, `acervo sync` ou `ref sync`:
// quem não os chamava ficava com o índice velho. Agora o fim de qualquer comando do motor olha, sem
// rede, se a última verificação tem mais de um dia; se tem, abre um processo à parte e volta na hora.
//
// - O processo faz UMA chamada (`GET /v1/indice/camadas`) e compara as versões. Nada mudou: acaba aí.
//   Mudou: roda o mesmo `sincronizarIndice` do `ref sync`, com a mesma trava e as mesmas conferências.
// - Não faz a primeira instalação: sem a camada nacional nesta máquina, quem baixa é o sync à vista.
// - Falha (sem rede, servidor fora, outro sync em curso) não aparece para o usuário nem muda o
//   resultado do comando: tenta de novo depois de uma hora, no próximo comando.
// - Desliga com `LEGALSQUAD_INDICE_AUTO=0` (a máquina) ou `"indice_automatico": false` em
//   `_legalsquad/config/acervo.json` (a pasta). Com o servidor de referência desligado, também não roda.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { setPriority } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolverConfigDeAcervo, servidorDeReferenciaLigado } from './acervo-config.js';
import {
  CAMADA_NACIONAL, FORMATO_INDICE, arquivoDaCamada, caminhosDaReferencia, lerEstadoDaReferencia, listarCamadasDoServidor, raizDaReferencia, sincronizarIndice,
} from './indice-sync.js';

const BIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'legalsquad.js');
const DESLIGADO = /^(?:0|n|nao|não|no|false|off|desligad[oa])$/i;

export const INTERVALO_MS = 24 * 60 * 60 * 1000;
/** Depois de uma tentativa (que falhou ou ainda está em curso), a próxima só daqui a uma hora. */
export const ESPERA_APOS_TENTATIVA_MS = 60 * 60 * 1000;

/** Comandos que já sincronizam, instalam ou são chamados em segundo plano: não disparam a verificação. */
const COMANDOS_SEM_VERIFICACAO = new Set(['init', 'install-global', 'update', 'acervo', 'contribuir']);

/** O comando pode disparar a verificação? O `ref sync` é a própria sincronização. */
export const comandoDispara = (comando, sub) => !COMANDOS_SEM_VERIFICACAO.has(comando) && !(comando === 'ref' && sub === 'sync');

export function verificacaoLigada(cwd, { env = process.env } = {}) {
  if (DESLIGADO.test(String(env.LEGALSQUAD_INDICE_AUTO ?? '').trim()) || env.LEGALSQUAD_INDICE_SYNC === '0') return false;
  if (!servidorDeReferenciaLigado(cwd, env)) return false;
  try {
    return JSON.parse(readFileSync(join(cwd, '_legalsquad', 'config', 'acervo.json'), 'utf8'))?.indice_automatico !== false;
  } catch {
    return true;
  }
}

const caminhoDoRegistro = (raiz) => join(caminhosDaReferencia(raiz).indice, 'verificacao.json');

/** O que a última verificação fez: `{ tentado_em, terminado_em, verificado_em, resultado, motivo }`. */
export function lerVerificacao(raiz) {
  try {
    const r = JSON.parse(readFileSync(caminhoDoRegistro(raiz), 'utf8'));
    return r && typeof r === 'object' && !Array.isArray(r) ? r : {};
  } catch {
    return {};
  }
}

function gravarVerificacao(raiz, dados) {
  const destino = caminhoDoRegistro(raiz);
  mkdirSync(dirname(destino), { recursive: true });
  const tmp = `${destino}.${process.pid}.novo`;
  writeFileSync(tmp, `${JSON.stringify({ ...lerVerificacao(raiz), ...dados }, null, 2)}\n`, 'utf8');
  renameSync(tmp, destino);
}

/** Aconteceu há menos de `ms`? Data no futuro (relógio corrigido) não segura a verificação para sempre. */
const recente = (iso, ms, agora) => {
  const idade = agora.getTime() - Date.parse(iso || '');
  return idade >= 0 && idade < ms;
};

/** A verificação está vencida? Só lê dois JSON pequenos, sem rede. */
export function verificacaoVencida(raiz, { agora = new Date() } = {}) {
  const v = lerVerificacao(raiz);
  if (recente(v.verificado_em, INTERVALO_MS, agora) || recente(v.tentado_em, ESPERA_APOS_TENTATIVA_MS, agora)) return false;
  const estado = lerEstadoDaReferencia(raiz);
  const nacional = estado.camadas[CAMADA_NACIONAL];
  if (!nacional?.versao || !existsSync(join(caminhosDaReferencia(raiz).indice, arquivoDaCamada(CAMADA_NACIONAL)))) return false;
  // O sync à vista (`update`, `ref sync`) também conta, salvo se a verificação falhou depois dele.
  const falhouDepois = v.resultado === 'falhou' && Date.parse(v.terminado_em) >= Date.parse(estado.atualizado_em);
  return falhouDepois || !estado.cobertura?.completa || !recente(estado.atualizado_em, INTERVALO_MS, agora);
}

/**
 * Se a verificação está vencida, abre o processo que a faz e volta na hora. Nunca lança, nunca escreve
 * na saída e nunca roda na suíte de testes. Devolve se disparou.
 */
export function dispararVerificacaoDoIndice(cwd, { env = process.env, bin = BIN, raiz, agora = new Date(), abrir = spawn } = {}) {
  try {
    if (env.NODE_TEST_CONTEXT || env.CI || !verificacaoLigada(cwd, { env })) return false;
    const onde = raiz || raizDaReferencia({ env });
    if (!verificacaoVencida(onde, { agora })) return false;
    // Antes de abrir: os comandos seguintes veem a tentativa e não abrem outro processo.
    gravarVerificacao(onde, { tentado_em: agora.toISOString() });
    const filho = abrir(process.execPath, [bin, 'ref', 'sync', '--automatico'], {
      cwd, detached: true, stdio: 'ignore', windowsHide: true, env: { ...env, LEGALSQUAD_RAIZ: cwd },
    });
    filho.on('error', () => {});
    filho.unref();
    return true;
  } catch {
    return false;
  }
}

/** O servidor publica alguma versão que esta máquina não tem? */
function temNovidade(raiz, estado, publicadas) {
  const { indice } = caminhosDaReferencia(raiz);
  return publicadas.some((c) => {
    const local = estado.camadas[c.camada];
    return local?.versao !== c.versao || local.formato !== FORMATO_INDICE || !existsSync(join(indice, arquivoDaCamada(c.camada)));
  });
}

/** O trabalho do processo à parte: pergunta as versões e só sincroniza se alguma mudou. Grava o resultado. */
export async function verificarIndice(cwd, { raiz = raizDaReferencia(), agora = () => new Date(), config = resolverConfigDeAcervo(cwd), ...http } = {}) {
  gravarVerificacao(raiz, { tentado_em: agora().toISOString() });
  const fim = (resultado, extra = {}) => {
    const em = agora().toISOString();
    gravarVerificacao(raiz, { terminado_em: em, resultado, motivo: null, ...(resultado === 'falhou' ? {} : { verificado_em: em }), ...extra });
    return { ok: resultado !== 'falhou', resultado, ...extra };
  };
  try {
    if (config.ok === false) return fim('falhou', { motivo: config.motivo });
    const acesso = { servidorUrl: config.servidorUrl, license: config.license, raiz, ...http };
    const lista = await listarCamadasDoServidor(acesso);
    if (!lista.ok || !lista.camadas.length) return fim('falhou', { motivo: lista.motivo || 'o servidor não listou nenhuma camada' });
    if (!temNovidade(raiz, lerEstadoDaReferencia(raiz), lista.camadas)) return fim('em-dia');
    const r = await sincronizarIndice({ ...acesso, anel: config.chavesPublicas, agora });
    const falhou = r.camadas.find((c) => ['falhou', 'sem-espaco'].includes(c.acao));
    if (!r.ok || r.motivo || r.parou || falhou) return fim('falhou', { motivo: falhou ? `${falhou.camada}: ${falhou.motivo}` : r.motivo || r.parou || 'índice nacional ausente' });
    return fim('atualizado', { camadas: r.camadas.filter((c) => ['delta', 'baixado'].includes(c.acao)).length });
  } catch (erro) {
    return fim('falhou', { motivo: erro.message });
  }
}

/** `ref sync --automatico`: o processo em segundo plano, com prioridade baixa e sem saída. */
export async function verificarIndiceEmSegundoPlano(cwd, opcoes = {}) {
  try { setPriority(10); } catch { /* o sistema não deixou: segue na prioridade normal */ }
  if (!verificacaoLigada(cwd)) return { success: true, desligado: true };
  const r = await verificarIndice(cwd, opcoes);
  return { success: r.ok, ...r };
}

/** Uma linha para o `ref estado`. */
export function descreverVerificacao(raiz, { ligada = true } = {}) {
  if (!ligada) return 'verificação diária: desligada';
  const v = lerVerificacao(raiz);
  const quando = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '?' : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }); };
  if (!v.terminado_em) return 'verificação diária: ligada, ainda não rodou nesta máquina';
  if (v.resultado === 'falhou') return `verificação diária: a última, em ${quando(v.terminado_em)}, falhou (${v.motivo || '?'}); tenta de novo sozinha`;
  return `verificação diária: a última, em ${quando(v.terminado_em)}, ${v.resultado === 'atualizado' ? `atualizou ${v.camadas} camada(s)` : 'não achou nada novo'}`;
}
