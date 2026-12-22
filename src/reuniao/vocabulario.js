// Vocabulário do transcritor: termos que o Whisper não conhece e escreve errado (nome do
// escritório, siglas, nomes de sistema). Vai como `prompt` em cada trecho, antes do fim do texto
// anterior. O código não traz termo nenhum: a lista é do usuário, `reuniao_vocabulario` do
// ~/.legalsquad/config.json. O Whisper lê só o fim do prompt (cerca de 224 tokens), então a lista
// é cortada num limite de caracteres, sempre em termo inteiro.
export const LIMITE_VOCABULARIO = 360;
const ABERTURA = 'Termos: ';
// Sem vocabulário, o prompt abre com uma frase neutra: o whisper-server sem prompt nenhum devolve
// fala em caixa alta e erra mais (medido em 15/12/2026 com fala sintética em pt-BR).
export const SEMENTE = 'Reunião em português do Brasil, num escritório de advocacia.';

/** Junta termos sem repetir (sem distinguir caixa) até o limite, sempre em termo inteiro. */
export function montarVocabulario(termos, limite = LIMITE_VOCABULARIO) {
  const vistos = new Set();
  const lista = [];
  let tamanho = ABERTURA.length + 1;
  for (const bruto of Array.isArray(termos) ? termos : []) {
    const t = String(bruto || '').replace(/\s+/g, ' ').trim();
    if (!t || vistos.has(t.toLowerCase())) continue;
    const custo = t.length + (lista.length ? 2 : 0);
    if (tamanho + custo > limite) break;
    vistos.add(t.toLowerCase());
    lista.push(t);
    tamanho += custo;
  }
  return lista.length ? `${ABERTURA}${lista.join(', ')}.` : '';
}

/** Prompt de um trecho: o vocabulário e o fim do texto anterior, que mantém nomes e grafia. */
export function promptDoTrecho(vocabulario, contexto, fimDoContexto = 160) {
  const fim = String(contexto || '').slice(-fimDoContexto).trim();
  return [vocabulario || SEMENTE, fim].filter(Boolean).join(' ');
}

/** O Whisper às vezes devolve o próprio prompt sobre ruído; um trecho assim não é fala. */
export function ecoDoVocabulario(texto) {
  const t = String(texto || '').trim();
  return t.startsWith(ABERTURA.trim()) || t.startsWith(SEMENTE.slice(0, 30));
}
