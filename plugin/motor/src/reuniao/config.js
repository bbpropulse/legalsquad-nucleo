// Endereços da gravação de reunião (`legalsquad reuniao`).
//
// As reuniões moram na pasta `reunioes/` do PROJETO onde a gravação foi aberta (a pasta com
// `_legalsquad/`, procurada da pasta atual para cima). A pasta é do cliente: a semente do
// .gitignore a barra, o indexador do acervo nunca a lê e o empacotador não a conhece. Fora de um
// projeto, vale `reuniao_root` do ~/.legalsquad/config.json e, sem ele, ~/.legalsquad/reuniao.
//
// O modelo do Whisper e a chave são da MÁQUINA, não do projeto: o modelo é grande e serve a todos
// os projetos; a chave fica longe dos arquivos cifrados, para quem copiar a pasta do projeto não
// levar junto o que a abre.
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { localizarWhisper } from './whisper.js';

export const PORTA_PADRAO = 8791;
export const PORTA_WHISPER_PADRAO = 8179;
export const MODELO_PADRAO = 'ggml-large-v3-turbo-q5_0.bin';

const casa = () => process.env.LEGALSQUAD_HOME || join(homedir(), '.legalsquad');

function lerConfigMaquina() {
  const arquivo = join(casa(), 'config.json');
  if (!existsSync(arquivo)) return {};
  try {
    return JSON.parse(readFileSync(arquivo, 'utf8'));
  } catch {
    return {};
  }
}

/** A pasta de projeto LegalSquad que contém `inicio` (ela mesma ou uma acima), ou null. */
export function projetoDe(inicio = process.cwd()) {
  let dir = resolve(inicio);
  for (;;) {
    if (existsSync(join(dir, '_legalsquad'))) return dir;
    const acima = dirname(dir);
    if (acima === dir) return null;
    dir = acima;
  }
}

/**
 * O modelo do Whisper: o do config da máquina, o baixado pelo `--preparar` ou, se esta máquina já
 * tem o mesmo modelo para a gravação de consultas do MedSquad, esse (são ~550 MB; não se baixa duas vezes).
 */
export function modeloDoWhisper(maquina, casaMaquina) {
  if (maquina.reuniao_modelo_whisper) return maquina.reuniao_modelo_whisper;
  const proprio = join(casaMaquina, 'modelos', MODELO_PADRAO);
  if (existsSync(proprio)) return proprio;
  try {
    const med = JSON.parse(readFileSync(join(homedir(), '.medsquad', 'config.json'), 'utf8')).copiloto_modelo_whisper;
    if (med && existsSync(med)) return med;
  } catch { /* sem MedSquad nesta máquina */ }
  return proprio;
}

/** Configuração efetiva. `sobrepor` existe para o teste apontar tudo para uma pasta temporária. */
export function configReuniao(sobrepor = {}) {
  const maquina = lerConfigMaquina();
  const casaMaquina = join(casa(), 'reuniao');
  const projeto = sobrepor.raiz ? null : projetoDe(sobrepor.cwd || process.cwd());

  let raiz;
  let origem;
  if (sobrepor.raiz) [raiz, origem] = [sobrepor.raiz, 'teste'];
  else if (process.env.LEGALSQUAD_REUNIAO_ROOT) [raiz, origem] = [process.env.LEGALSQUAD_REUNIAO_ROOT, 'ambiente'];
  else if (projeto) [raiz, origem] = [join(projeto, 'reunioes'), 'projeto'];
  else if (maquina.reuniao_root) [raiz, origem] = [maquina.reuniao_root, 'config'];
  else [raiz, origem] = [casaMaquina, 'padrao'];

  // No projeto, a pasta `reunioes/` já é a pasta das reuniões; nas outras raízes, elas ficam
  // numa subpasta.
  const reunioes = origem === 'projeto' ? raiz : join(raiz, 'reunioes');

  return {
    raiz,
    origem,
    projeto,
    reunioes,
    chave: sobrepor.chave || process.env.LEGALSQUAD_REUNIAO_CHAVE || join(casa(), 'reuniao-chave.bin'),
    modelo: sobrepor.modelo || modeloDoWhisper(maquina, casaMaquina),
    // O programa whisper-server: o do config › o que o `--preparar` instalou (Windows e Linux) › o do PATH.
    pastaWhisper: join(casaMaquina, 'whisper'),
    whisper: sobrepor.whisper || localizarWhisper({ configurado: maquina.reuniao_whisper, pasta: join(casaMaquina, 'whisper') }) || 'whisper-server',
    portaWhisper: Number(sobrepor.portaWhisper || maquina.reuniao_porta_whisper || PORTA_WHISPER_PADRAO),
    idioma: maquina.reuniao_idioma || 'pt',
    vocabulario: sobrepor.vocabulario || maquina.reuniao_vocabulario || [],
  };
}
