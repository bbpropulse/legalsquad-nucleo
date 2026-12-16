/* global AudioWorkletProcessor, registerProcessor */
// Roda no thread de áudio: repassa ao thread principal os dois canais (0 = microfone, 1 = áudio do computador).
class Captura extends AudioWorkletProcessor {
  process(entradas) {
    const e = entradas[0];
    if (e && e[0]) this.port.postMessage([e[0].slice(0), (e[1] || new Float32Array(e[0].length)).slice(0)]);
    return true;
  }
}
registerProcessor('captura', Captura);
