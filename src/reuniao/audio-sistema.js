// Som do computador sem compartilhar a tela, no Mac: o captador nativo (mac/captar-audio-sistema,
// Core Audio process tap, macOS 14.2+) entrega PCM 16 kHz mono e o servidor o põe no canal Online
// de cada pedaço que a página manda. A página, nesse modo, manda só o microfone.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { release } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TAXA } from './audio.js';

export const CAPTADOR_MAC = join(dirname(fileURLToPath(import.meta.url)), 'mac', 'captar-audio-sistema');

/** O Mac desta máquina capta o som do sistema sem a tela? (macOS 14.2+ é Darwin 23.2+.) */
export function sistemaNativoDisponivel({ plataforma = process.platform, darwin = release(), binario = CAPTADOR_MAC } = {}) {
  if (plataforma !== 'darwin' || !existsSync(binario)) return false;
  const [maior, menor] = darwin.split('.').map(Number);
  return maior > 23 || (maior === 23 && menor >= 2);
}

export class AudioDoSistema {
  constructor({ binario = CAPTADOR_MAC, gerar = spawn } = {}) {
    this.fila = [];
    this.amostras = 0;
    this.sobra = null;
    this.alinhado = false;
    this.erro = null;
    this.processo = gerar(binario, [], { stdio: ['ignore', 'pipe', 'pipe'] });
    this.processo.stdout.on('data', (c) => this.guardar(c));
    this.pronto = new Promise((ok) => {
      const limite = setTimeout(() => { this.erro = this.erro || 'o captador não respondeu'; ok(false); }, 5000);
      this.processo.stderr.on('data', (d) => {
        const t = String(d);
        if (/PRONTO/.test(t)) { clearTimeout(limite); ok(true); }
        const m = t.match(/ERRO ([^\n]*)/);
        if (m) { this.erro = m[1]; clearTimeout(limite); ok(false); }
      });
      this.processo.on('error', (e) => { this.erro = e.message; clearTimeout(limite); ok(false); });
      this.processo.on('exit', () => { clearTimeout(limite); ok(false); });
    });
  }

  guardar(c) {
    let buf = this.sobra ? Buffer.concat([this.sobra, c]) : c;
    if (buf.length % 2) { this.sobra = buf.subarray(buf.length - 1); buf = buf.subarray(0, buf.length - 1); } else this.sobra = null;
    if (!buf.length) return;
    const pcm = new Int16Array(buf.length / 2);
    for (let i = 0; i < pcm.length; i++) pcm[i] = buf.readInt16LE(i * 2);
    this.fila.push(pcm);
    this.amostras += pcm.length;
  }

  descartar(n) {
    while (n > 0 && this.fila.length) {
      const p = this.fila[0];
      if (p.length <= n) { this.fila.shift(); n -= p.length; this.amostras -= p.length; } else { this.fila[0] = p.subarray(n); this.amostras -= n; n = 0; }
    }
  }

  /**
   * As `n` amostras do sistema que correspondem ao pedaço do microfone que acabou de chegar.
   * Os dois relógios andam juntos; na primeira vez, e depois de pausa (fila sobrando mais de 1 s),
   * alinha pelo fim: o que sobra é o que tocou antes do microfone começar ou durante a pausa.
   */
  tirar(n) {
    if (!this.alinhado || this.amostras > n + TAXA) { this.descartar(this.amostras - n); this.alinhado = true; }
    const out = new Int16Array(n);
    let i = 0;
    while (i < n && this.fila.length) {
      const p = this.fila[0];
      const k = Math.min(p.length, n - i);
      out.set(p.subarray(0, k), i);
      i += k;
      if (k === p.length) this.fila.shift(); else this.fila[0] = p.subarray(k);
      this.amostras -= k;
    }
    return out;
  }

  /** Põe o som do sistema no canal 1 (Online) de um pedaço intercalado [microfone, computador]. */
  misturar(intercalado) {
    const n = intercalado.length / 2;
    const sistema = this.tirar(n);
    for (let i = 0; i < n; i++) intercalado[i * 2 + 1] = sistema[i];
    return intercalado;
  }

  parar() {
    try { this.processo.kill(); } catch { /* já saiu */ }
  }
}
