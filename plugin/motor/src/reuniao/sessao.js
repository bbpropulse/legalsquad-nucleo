// Uma reunião gravada. Identificada por código, nunca por nome de cliente.
//
//   reunioes/<codigo>/meta.json              estado, horários, registro do aviso aos participantes (sem dado do cliente)
//   reunioes/<codigo>/audio/000001.pcm.enc   cada pedaço recebido, cifrado, na ordem (dois canais intercalados)
//   reunioes/<codigo>/transcricao.json.enc   trechos transcritos, cifrados
//
// Dois canais, transcritos cada um sozinho: o microfone (`sala`: quem está com você) e o áudio do
// computador (`online`: quem fala pela reunião online, no Meet, Zoom ou Teams). Com caixa de som,
// o microfone também capta a voz que sai do computador; o trecho da sala que repete um trecho
// online do mesmo momento é marcado como eco e sai da transcrição (fica no arquivo).
//
// Retenção: o áudio fica até o profissional mandar descartá-lo (`descartarAudio`), depois que a ata
// estiver pronta. Aí a pasta `audio/` vai para a Lixeira, cifrada como estava. A transcrição fica.
import { randomBytes } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { QUADRO, TAXA, deBuffer, ehEco, envoltoria, juntar, pontoDeCorte, rms, separarCanais, wav } from './audio.js';
import { gravarCifrado, lerCifrado } from './cofre.js';

const CODIGO = /^R-\d{8}-\d{4}-[A-Z0-9]{4}$/;
const SILENCIO = 0.004;
export const FONTES = ['sala', 'online'];
export const ROTULO = { sala: 'Sala', online: 'Online' };

export function novoCodigo(agora = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  const data = `${agora.getFullYear()}${p(agora.getMonth() + 1)}${p(agora.getDate())}`;
  const hora = `${p(agora.getHours())}${p(agora.getMinutes())}`;
  const sufixo = randomBytes(3).toString('base64').replace(/[^A-Za-z0-9]/g, '').toUpperCase().padEnd(4, 'X').slice(0, 4);
  return `R-${data}-${hora}-${sufixo}`;
}

export function codigoValido(c) { return CODIGO.test(String(c || '')); }

const palavras = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .split(/[^a-z0-9]+/).filter((p) => p.length >= 3);

/**
 * Marca como eco o trecho da sala que repete o som do computador (a voz que saiu da caixa de som e
 * voltou pelo microfone). Duas provas, e basta uma: a acústica, feita na hora em que o trecho é
 * cortado (`eco_acustico`, pela envoltória de energia dos dois canais), e a do texto: intervalos a
 * até `folga` segundos e ao menos `limiar` das palavras da sala nos trechos online vizinhos.
 */
export function marcarEcos(trechos, { folga = 3, limiar = 0.6 } = {}) {
  const online = trechos.filter((t) => t.fonte === 'online');
  for (const t of trechos) {
    if (t.fonte !== 'sala') continue;
    if (t.eco_acustico) { t.eco = true; continue; }
    const minhas = palavras(t.texto);
    if (minhas.length < 3) { delete t.eco; continue; }
    const vizinhas = new Set(online
      .filter((o) => o.inicio_s <= t.fim_s + folga && o.fim_s >= t.inicio_s - folga)
      .flatMap((o) => palavras(o.texto)));
    const comuns = minhas.filter((p) => vizinhas.has(p)).length;
    if (vizinhas.size && comuns / minhas.length >= limiar) t.eco = true;
    else delete t.eco;
  }
  return trechos;
}

const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Texto da reunião, em ordem de tempo, sem os ecos. Com as duas fontes, cada linha diz de onde veio. */
export function textoDosTrechos(trechos) {
  const visiveis = trechos.filter((t) => !t.eco);
  const duas = new Set(visiveis.map((t) => t.fonte || 'sala')).size > 1;
  return [...visiveis].sort((a, b) => a.inicio_s - b.inicio_s || (a.n || 0) - (b.n || 0))
    .map((t) => `[${mmss(t.inicio_s)}] ${duas ? `${ROTULO[t.fonte || 'sala']}: ` : ''}${t.texto}`).join('\n');
}

export class Sessao {
  constructor({ dir, codigo, chave, transcritor, meta }) {
    this.dir = dir;
    this.codigo = codigo;
    this.chave = chave;
    this.transcritor = transcritor;
    this.meta = meta;
    this.pendente = FONTES.map(() => new Int16Array(0));
    const recebidas = meta.amostras_recebidas || 0;
    this.offset = FONTES.map(() => recebidas); // amostra onde começa o `pendente` de cada canal
    this.trechos = existsSync(this.arqTranscricao) ? JSON.parse(lerCifrado(chave, this.arqTranscricao).toString('utf8')) : [];
    this.processando = 0;
    this.erro = null;
    // Envoltória de energia de cada canal desde o começo da sessão aberta (10 ms por quadro), para
    // a prova acústica do eco. Fica só em memória: 100 números por segundo por canal.
    this.env = FONTES.map(() => []);
    this.envResto = FONTES.map(() => new Int16Array(0));
    this.envBase = recebidas / QUADRO;
  }

  /** A prova acústica: o trecho do microfone entre `ini` e `fim` (amostras) só repete o computador? */
  ecoAcustico(ini, fim) {
    const a = Math.max(0, Math.floor(ini / QUADRO - this.envBase));
    const b = Math.max(a, Math.floor(fim / QUADRO - this.envBase));
    if (b - a < 50) return null;
    return ehEco(Float32Array.from(this.env[0].slice(a, b)), Float32Array.from(this.env[1].slice(a, b)));
  }

  get arqMeta() { return join(this.dir, 'meta.json'); }
  get arqTranscricao() { return join(this.dir, 'transcricao.json.enc'); }

  static criar({ raiz, chave, transcritor, aviso }) {
    if (!aviso) throw new Error('a gravação só começa depois de registrado que os participantes foram avisados');
    const codigo = novoCodigo();
    const dir = join(raiz, codigo);
    mkdirSync(join(dir, 'audio'), { recursive: true, mode: 0o700 });
    const agora = new Date().toISOString();
    const meta = {
      codigo,
      criada_em: agora,
      estado: 'gravando',
      aviso_aos_participantes: { registrado_em: agora, forma: 'participantes avisados da gravação, registrado pelo profissional na tela' },
      canais: FONTES,
      proximo_pedaco: 1,
      amostras_recebidas: 0,
    };
    const s = new Sessao({ dir, codigo, chave, transcritor, meta });
    s.salvarMeta();
    return s;
  }

  static abrir({ raiz, codigo, chave, transcritor }) {
    if (!codigoValido(codigo)) throw new Error('código de reunião inválido');
    const dir = join(raiz, codigo);
    const meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8'));
    return new Sessao({ dir, codigo, chave, transcritor, meta });
  }

  salvarMeta() { writeFileSync(this.arqMeta, JSON.stringify(this.meta, null, 2), { mode: 0o600 }); }
  salvarTranscricao() { gravarCifrado(this.chave, this.arqTranscricao, JSON.stringify(this.trechos)); }

  /** Recebe um pedaço do navegador (dois canais intercalados). Pedaço fora de ordem é recusado com o número esperado. */
  receber(seq, buf) {
    if (this.meta.estado !== 'gravando') return { ok: false, erro: 'reunião encerrada' };
    if (seq !== this.meta.proximo_pedaco) return { ok: false, esperado: this.meta.proximo_pedaco };
    const pcm = deBuffer(buf);
    gravarCifrado(this.chave, join(this.dir, 'audio', `${String(seq).padStart(6, '0')}.pcm.enc`), Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength));
    const canais = separarCanais(pcm);
    this.meta.proximo_pedaco = seq + 1;
    this.meta.amostras_recebidas = (this.meta.amostras_recebidas || 0) + canais[0].length;
    if (!this.meta.online_captado && rms(canais[1]) >= SILENCIO) this.meta.online_captado = true;
    this.salvarMeta();
    canais.forEach((c, i) => {
      const junto = juntar(this.envResto[i], c);
      const usados = Math.floor(junto.length / QUADRO) * QUADRO;
      for (const v of envoltoria(junto.subarray(0, usados))) this.env[i].push(v);
      this.envResto[i] = junto.slice(usados);
    });
    canais.forEach((c, i) => {
      this.pendente[i] = juntar(this.pendente[i], c);
      for (let corte = pontoDeCorte(this.pendente[i]); corte > 0; corte = pontoDeCorte(this.pendente[i])) {
        this.despachar(i, this.pendente[i].subarray(0, corte));
        this.offset[i] += corte;
        this.pendente[i] = this.pendente[i].slice(corte);
      }
    });
    return { ok: true, nivel: rms(canais[0]), nivel_online: rms(canais[1]) };
  }

  despachar(canal, trecho) {
    if (trecho.length < TAXA / 2 || rms(trecho) < SILENCIO) return;
    const fonte = FONTES[canal];
    const inicio = this.offset[canal] / TAXA;
    const fim = (this.offset[canal] + trecho.length) / TAXA;
    const copia = trecho.slice();
    const prova = fonte === 'sala' ? this.ecoAcustico(this.offset[canal], this.offset[canal] + trecho.length) : null;
    // O contexto é a conversa até aqui, dos dois canais: a pergunta de um lado ajuda a transcrever a resposta do outro.
    const contexto = this.trechos.filter((t) => !t.eco && t.inicio_s < inicio).sort((a, b) => a.inicio_s - b.inicio_s).map((t) => t.texto).join(' ');
    this.processando++;
    this.transcritor.transcrever(copia, contexto)
      .then((texto) => {
        if (texto) {
          // Ordem de chegada, não de tempo: o `desde` de quem acompanha conta trechos já vistos, e um
          // canal pode terminar de transcrever depois do outro. O tempo vai em `inicio_s`.
          this.trechos.push({ n: this.trechos.length + 1, fonte, inicio_s: Math.round(inicio * 10) / 10, fim_s: Math.round(fim * 10) / 10, texto, ...(prova && prova.eco ? { eco_acustico: true } : {}) });
          marcarEcos(this.trechos);
          this.salvarTranscricao();
        }
      })
      .catch((e) => { this.erro = `falha na transcrição de um trecho (${e.message}); o áudio está salvo`; })
      .finally(() => { this.processando--; });
  }

  async encerrar() {
    if (this.meta.estado === 'gravando') {
      this.pendente.forEach((p, i) => { if (p.length) this.despachar(i, p); this.offset[i] += p.length; });
      this.pendente = FONTES.map(() => new Int16Array(0));
      this.meta.estado = 'encerrada';
      this.meta.encerrada_em = new Date().toISOString();
      this.meta.duracao_s = Math.round((this.meta.amostras_recebidas || 0) / TAXA);
      this.salvarMeta();
    }
    while (this.processando > 0) await new Promise((ok) => setTimeout(ok, 100));
    this.salvarTranscricao();
    return this.estado();
  }

  estado(desde = 0) {
    return {
      codigo: this.codigo,
      estado: this.meta.estado,
      duracao_s: Math.round((this.meta.amostras_recebidas || 0) / TAXA),
      online_captado: !!this.meta.online_captado,
      processando: this.processando,
      erro: this.erro,
      trechos: this.trechos.slice(desde),
      total_trechos: this.trechos.length,
    };
  }

  /** Reconstitui o áudio inteiro (WAV de dois canais) e o texto, em claro, para quem tem a chave. */
  exportar({ semAudio = false } = {}) {
    const texto = textoDosTrechos(this.trechos);
    if (semAudio) return { texto };
    const dirAudio = join(this.dir, 'audio');
    if (!existsSync(dirAudio)) return { texto, wav: null };
    const partes = readdirSync(dirAudio).filter((f) => f.endsWith('.pcm.enc')).sort()
      .map((f) => deBuffer(lerCifrado(this.chave, join(dirAudio, f))));
    const total = partes.reduce((n, p) => n + p.length, 0);
    const pcm = new Int16Array(total);
    let i = 0;
    for (const p of partes) { pcm.set(p, i); i += p.length; }
    return { wav: wav(pcm, FONTES.length), texto };
  }
}

/**
 * A Lixeira desta máquina: `LEGALSQUAD_LIXEIRA` › ~/.Trash (macOS) › no Windows, a pasta de
 * descartados do LegalSquad (a Lixeira do Windows não é uma pasta onde se possa mover arquivo) ›
 * ~/.local/share/Trash/files (Linux).
 */
export function lixeiraPadrao(env = process.env, home = homedir(), plataforma = process.platform) {
  if (env.LEGALSQUAD_LIXEIRA) return env.LEGALSQUAD_LIXEIRA;
  if (plataforma === 'darwin') return join(home, '.Trash');
  if (plataforma === 'win32') return join(env.LEGALSQUAD_HOME || join(home, '.legalsquad'), 'reuniao', 'descartados');
  return join(home, '.local', 'share', 'Trash', 'files');
}

/**
 * O profissional terminou a ata e mandou descartar o áudio: ele vai para a Lixeira, cifrado como
 * estava. Só depois de encerrada e com transcrição gravada: descartar uma reunião sem texto
 * apagaria a única fonte que há.
 */
Sessao.prototype.descartarAudio = function descartarAudio({ lixeira = lixeiraPadrao() } = {}) {
  if (this.meta.estado !== 'encerrada') return { ok: false, erro: 'encerre a reunião antes de descartar o áudio' };
  if (!existsSync(this.arqTranscricao) || !this.trechos.length) return { ok: false, erro: 'sem transcrição gravada; o áudio é a única fonte e não será descartado' };
  const dirAudio = join(this.dir, 'audio');
  if (!existsSync(dirAudio) || this.meta.audio === 'na_lixeira') return { ok: true, lixeira: null };
  mkdirSync(lixeira, { recursive: true });
  const destino = join(lixeira, `${this.codigo}-audio-${Date.now()}`);
  try {
    renameSync(dirAudio, destino);
  } catch (error) {
    if (error.code !== 'EXDEV') throw error;
    // Lixeira noutro disco: copia para lá e só então tira daqui. A cópia na Lixeira existe antes.
    cpSync(dirAudio, destino, { recursive: true });
    rmSync(dirAudio, { recursive: true });
  }
  this.meta.audio = 'na_lixeira';
  this.meta.audio_na_lixeira_em = new Date().toISOString();
  this.meta.audio_lixeira = destino;
  this.salvarMeta();
  return { ok: true, lixeira: destino };
};

export function listarReunioes(raiz) {
  if (!existsSync(raiz)) return [];
  return readdirSync(raiz).filter(codigoValido).sort().reverse().map((codigo) => {
    try { return JSON.parse(readFileSync(join(raiz, codigo, 'meta.json'), 'utf8')); } catch { return { codigo, estado: 'ilegivel' }; }
  });
}
