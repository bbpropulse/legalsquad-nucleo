// Áudio PCM 16 kHz, 16 bits: o formato que o Whisper quer. O navegador manda dois canais
// intercalados (0 = microfone, 1 = áudio do computador), e cada canal é transcrito sozinho.
// Aqui ficam só contas sobre amostras, nada de matéria do caso.
export const TAXA = 16000;

export function rms(pcm, inicio = 0, fim = pcm.length) {
  let soma = 0;
  const n = Math.max(1, fim - inicio);
  for (let i = inicio; i < fim; i++) soma += pcm[i] * pcm[i];
  return Math.sqrt(soma / n) / 32768;
}

/**
 * Onde cortar o buffer para transcrever sem partir palavra: procura, entre `minimo` e o fim,
 * a janela de 300 ms mais silenciosa e corta no meio dela. Buffer acima de `maximo` corta
 * mesmo sem silêncio, para a fala contínua não ficar sem transcrição.
 * Devolve o índice da amostra de corte ou -1 (ainda não é hora).
 */
export function pontoDeCorte(pcm, { minimo = 8 * TAXA, maximo = 20 * TAXA, janela = 0.3 * TAXA } = {}) {
  if (pcm.length < minimo) return -1;
  const passo = Math.floor(janela / 3);
  let melhor = -1;
  let menor = Infinity;
  const inicioBusca = Math.max(0, Math.min(minimo - 3 * TAXA, pcm.length - janela));
  for (let i = inicioBusca; i + janela <= pcm.length; i += passo) {
    const e = rms(pcm, i, i + janela);
    if (e < menor) { menor = e; melhor = i + Math.floor(janela / 2); }
  }
  if (menor < 0.012) return melhor;
  return pcm.length >= maximo ? melhor : -1;
}

export function wav(pcm, canais = 1) {
  const dados = Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + dados.length, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(canais, 22);
  h.writeUInt32LE(TAXA, 24); h.writeUInt32LE(TAXA * 2 * canais, 28); h.writeUInt16LE(2 * canais, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(dados.length, 40);
  return Buffer.concat([h, dados]);
}

export function juntar(a, b) {
  const r = new Int16Array(a.length + b.length);
  r.set(a, 0); r.set(b, a.length);
  return r;
}

export function deBuffer(buf) {
  // Copia para garantir alinhamento de 2 bytes (Buffer do Node pode vir desalinhado).
  const copia = Buffer.from(buf);
  return new Int16Array(copia.buffer, copia.byteOffset, Math.floor(copia.length / 2));
}

/** Separa o PCM intercalado de dois canais em [microfone, computador]. Amostra ímpar sobrando é descartada. */
export function separarCanais(pcm) {
  const n = Math.floor(pcm.length / 2);
  const a = new Int16Array(n);
  const b = new Int16Array(n);
  for (let i = 0; i < n; i++) { a[i] = pcm[2 * i]; b[i] = pcm[2 * i + 1]; }
  return [a, b];
}

/** Envoltória de energia: o RMS de cada quadro de 10 ms (160 amostras), em 0..1. */
export const QUADRO = TAXA / 100;
export function envoltoria(pcm) {
  const n = Math.floor(pcm.length / QUADRO);
  const r = new Float32Array(n);
  for (let q = 0; q < n; q++) r[q] = rms(pcm, q * QUADRO, (q + 1) * QUADRO);
  return r;
}

/**
 * O microfone, nesta janela, só repete o som do computador? Com caixa de som, a voz de quem fala
 * pela reunião online sai do alto-falante e volta pelo microfone, um pouco depois e mais baixa.
 * Compara as envoltórias de energia (10 ms) com atraso de até `atrasoMax` quadros: eco é a
 * envoltória do microfone seguir a do computador enquanto ele tem som (correlação alta) sem fala própria, isto é, quase
 * nenhum quadro com som no microfone enquanto o computador está em silêncio.
 */
export function ehEco(micEnv, pcEnv, { atrasoMax = 30, correlacaoMin = 0.6, propriaMax = 0.15, vozMic = 0.006, silencioPc = 0.003 } = {}) {
  const n = Math.min(micEnv.length, pcEnv.length);
  if (n < 50) return { eco: false, correlacao: 0, propria: 1 };
  let melhor = -1;
  let atraso = 0;
  for (let d = 0; d <= atrasoMax; d++) {
    let sa = 0; let sb = 0; let sab = 0; let saa = 0; let sbb = 0; let k = 0;
    for (let i = d; i < n; i++) {
      // Só os quadros em que o computador tem som: o que conta é a forma da fala (sílabas), não o
      // liga e desliga, que coincide também entre duas pessoas que param de falar juntas.
      if (pcEnv[i - d] < silencioPc) continue;
      const a = micEnv[i]; const b = pcEnv[i - d];
      sa += a; sb += b; sab += a * b; saa += a * a; sbb += b * b; k++;
    }
    if (k < 30) continue;
    const cov = sab - (sa * sb) / k;
    const den = Math.sqrt((saa - (sa * sa) / k) * (sbb - (sb * sb) / k));
    const c = den > 0 ? cov / den : 0;
    if (c > melhor) { melhor = c; atraso = d; }
  }
  let voz = 0; let propria = 0;
  for (let i = atraso; i < n; i++) {
    if (micEnv[i] < vozMic) continue;
    voz++;
    // Fala própria: o microfone tem som e o computador estava em silêncio no quadro que o explicaria.
    let pcAtivo = false;
    for (let j = Math.max(0, i - atrasoMax); j <= i; j++) if (pcEnv[j] >= silencioPc) { pcAtivo = true; break; }
    if (!pcAtivo) propria++;
  }
  const fracao = voz ? propria / voz : 1;
  return { eco: melhor >= correlacaoMin && fracao <= propriaMax, correlacao: Math.round(melhor * 100) / 100, propria: Math.round(fracao * 100) / 100 };
}
