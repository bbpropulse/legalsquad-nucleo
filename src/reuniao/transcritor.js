// Transcrição local: um whisper-server (Whisper local: Homebrew no Mac, pacote oficial no Windows e no Linux) em 127.0.0.1, com o modelo carregado uma vez.
// O áudio vai por HTTP local, em memória: nenhum WAV em claro toca o disco.
// Fila única: o servidor do Whisper atende um pedido por vez.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { wav } from './audio.js';
import { ecoDoVocabulario, promptDoTrecho } from './vocabulario.js';
import { acharNoPath } from './whisper.js';

// Frases que o Whisper inventa sobre silêncio ou ruído (legenda de vídeo, agradecimento).
const ALUCINACOES = [/amara\.org/i, /legendas? pela comunidade/i, /^\s*legenda\b/i, /inscreva-se/i, /^\s*obrigad[oa]\.?\s*$/i, /^\s*\[.*\]\s*$/];

export function filtrarAlucinacao(texto) {
  const t = (texto || '').replace(/\s+/g, ' ').trim();
  if (!t) return '';
  return ALUCINACOES.some((re) => re.test(t)) ? '' : t;
}

export class Transcritor {
  constructor({ modelo, porta, idioma = 'pt', vocabulario = '', binario = 'whisper-server', fetchImpl = fetch }) {
    this.vocabulario = vocabulario;
    this.modelo = modelo;
    this.porta = porta;
    this.idioma = idioma;
    this.binario = binario;
    this.fetch = fetchImpl;
    this.processo = null;
    this.fila = Promise.resolve();
  }

  url(rota = '') { return `http://127.0.0.1:${this.porta}${rota}`; }

  async vivo() {
    try {
      const r = await this.fetch(this.url('/'), { signal: AbortSignal.timeout(1500) });
      return r.ok || r.status === 404;
    } catch {
      return false;
    }
  }

  /** Diz o que falta para transcrever, em vez de falhar no meio da reunião. */
  diagnostico() {
    const faltas = [];
    const temPasta = /[\\/]/.test(this.binario);
    if (temPasta ? !existsSync(this.binario) : !acharNoPath(this.binario)) faltas.push('o programa do Whisper (whisper-server)');
    if (!existsSync(this.modelo)) faltas.push(`modelo do Whisper em ${this.modelo}`);
    return faltas;
  }

  async iniciar() {
    if (await this.vivo()) return;
    const faltas = this.diagnostico();
    if (faltas.length) throw new Error(`transcrição indisponível: falta ${faltas.join(' e ')}`);
    this.processo = spawn(this.binario, ['-m', this.modelo, '-l', this.idioma, '--host', '127.0.0.1', '--port', String(this.porta)], {
      stdio: 'ignore', // o log do whisper-server não sai em lugar nenhum: ele não deveria ter texto, mas não confiamos
      windowsHide: true,
    });
    this.processo.on('error', () => { this.processo = null; });
    this.processo.on('exit', () => { this.processo = null; });
    for (let i = 0; i < 60; i++) {
      if (await this.vivo()) return;
      await new Promise((ok) => setTimeout(ok, 500));
    }
    throw new Error('o servidor do Whisper não respondeu em 30 s');
  }

  parar() {
    if (this.processo) { this.processo.kill(); this.processo = null; }
  }

  /** Transcreve um trecho PCM. O prompt leva o vocabulário e o fim do texto anterior (`contexto`). */
  transcrever(pcm, contexto = '') {
    const tarefa = this.fila.then(async () => {
      const form = new FormData();
      form.append('file', new Blob([wav(pcm)], { type: 'audio/wav' }), 'trecho.wav');
      form.append('response_format', 'json');
      form.append('temperature', '0');
      const prompt = promptDoTrecho(this.vocabulario, contexto);
      if (prompt) form.append('prompt', prompt);
      const r = await this.fetch(this.url('/inference'), { method: 'POST', body: form, signal: AbortSignal.timeout(120000) });
      if (!r.ok) throw new Error(`Whisper respondeu ${r.status}`);
      const j = await r.json();
      return ecoDoVocabulario(j.text) ? '' : filtrarAlucinacao(j.text);
    });
    this.fila = tarefa.catch(() => {});
    return tarefa;
  }
}
