// O Whisper local da gravação de reuniões, em qualquer sistema.
//
// macOS: o whisper-cpp do Homebrew (é o caminho que o Homebrew mantém atualizado e assinado).
// Windows e Linux: o pacote oficial do whisper.cpp publicado no GitHub do projeto, numa versão fixa
// e conferido pelo sha256 antes de abrir. Fica na pasta da máquina (~/.legalsquad/reuniao/whisper),
// sem exigir administrador nem mexer no PATH. O modelo também é conferido pelo sha256.
//
// Nada aqui chama `which`, `curl` ou `brew` no Windows: a busca no PATH e o download são do Node.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export const VERSAO_WHISPER = 'b5907';
const BASE = `https://github.com/ggml-org/whisper.cpp/releases/download/${VERSAO_WHISPER}`;

/** Pacote oficial por sistema e arquitetura: arquivo, sha256 publicado e onde o servidor fica dentro dele. */
export const PACOTES = Object.freeze({
  'win32-x64': { arquivo: 'whisper-bin-x64.zip', sha256: 'ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b', servidor: join('Release', 'whisper-server.exe') },
  'win32-arm64': { arquivo: 'whisper-bin-win-cpu-arm64.zip', sha256: '4e522946827dcbc517d3cd7ee8d6cfe760e8143076924ac8513622694aa3ccfd', servidor: join('Release', 'whisper-server.exe') },
  'linux-x64': { arquivo: 'whisper-bin-ubuntu-x64.tar.gz', sha256: 'a6199027fe5b4239c84171d2bca4c0ff44ec86a515494d5a39b237b212d429bd', servidor: join('whisper-bin-ubuntu-x64', 'whisper-server') },
  'linux-arm64': { arquivo: 'whisper-bin-ubuntu-arm64.tar.gz', sha256: 'da2e86ac058e1db0281167355428665b82c0d92e4506d186a3894bec55ceefef', servidor: join('whisper-bin-ubuntu-arm64', 'whisper-server') },
});

/** sha256 do modelo padrão (o mesmo que o Hugging Face publica como X-Linked-ETag). */
export const SHA256_MODELO = { 'ggml-large-v3-turbo-q5_0.bin': '394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2' };

/** Procura um programa no PATH sem `which` (que o Windows não tem), com PATHEXT no Windows. */
export function acharNoPath(nome, { env = process.env, plataforma = process.platform } = {}) {
  const pastas = String(env.PATH || env.Path || '').split(plataforma === 'win32' ? ';' : delimiter).filter(Boolean);
  const extensoes = plataforma === 'win32' ? ['', ...String(env.PATHEXT || '.EXE;.CMD;.BAT').split(';').map((e) => e.toLowerCase())] : [''];
  for (const pasta of pastas) {
    for (const ext of extensoes) {
      const caminho = join(pasta, nome + ext);
      try { if (statSync(caminho).isFile()) return caminho; } catch { /* segue */ }
    }
  }
  return null;
}

/** Onde o servidor do Whisper instalado pelo LegalSquad fica nesta máquina (se o pacote existe para ela). */
export function servidorInstalado(pasta, { plataforma = process.platform, arquitetura = process.arch } = {}) {
  const pacote = PACOTES[`${plataforma}-${arquitetura}`];
  return pacote ? join(pasta, pacote.servidor) : null;
}

/**
 * O programa whisper-server a usar: o do config da máquina › o instalado pelo LegalSquad › o do PATH
 * (no Mac, o do Homebrew). Devolve null quando não há nenhum.
 */
export function localizarWhisper({ configurado, pasta, env, plataforma = process.platform, arquitetura = process.arch } = {}) {
  if (configurado) return existsSync(configurado) ? configurado : null;
  const proprio = pasta ? servidorInstalado(pasta, { plataforma, arquitetura }) : null;
  if (proprio && existsSync(proprio)) return proprio;
  return acharNoPath('whisper-server', { env, plataforma });
}

async function sha256De(arquivo) {
  const h = createHash('sha256');
  await pipeline(createReadStream(arquivo), h);
  return h.digest('hex');
}

/** Baixa para `destino` (via `.parcial`), conferindo o sha256 quando ele é conhecido. */
export async function baixar(url, destino, { sha256, log = console.log, fetchImpl = fetch } = {}) {
  mkdirSync(dirname(destino), { recursive: true });
  const parcial = `${destino}.parcial`;
  const r = await fetchImpl(url, { redirect: 'follow' });
  if (!r.ok || !r.body) throw new Error(`download recusado (${r.status}) em ${url}`);
  const total = Number(r.headers.get('content-length')) || 0;
  let recebido = 0;
  let proximo = 0.1;
  const corpo = Readable.fromWeb(r.body);
  corpo.on('data', (c) => {
    recebido += c.length;
    if (total && recebido / total >= proximo) { log(`  ${Math.round((recebido / total) * 100)}%`); proximo += 0.1; }
  });
  try {
    await pipeline(corpo, createWriteStream(parcial));
    if (sha256) {
      const obtido = await sha256De(parcial);
      if (obtido !== sha256) throw new Error(`o arquivo baixado não confere (sha256 ${obtido.slice(0, 12)}…, esperado ${sha256.slice(0, 12)}…)`);
    }
  } catch (e) {
    rmSync(parcial, { force: true });
    throw e;
  }
  renameSync(parcial, destino);
  return destino;
}

/** Abre .zip e .tar.gz com o `tar` do sistema (o Windows 10 e 11 trazem o bsdtar como tar.exe). */
function extrair(arquivo, pasta, plataforma) {
  mkdirSync(pasta, { recursive: true });
  const r = spawnSync('tar', ['-xf', arquivo, '-C', pasta], { stdio: 'ignore' });
  if (r.status === 0) return true;
  if (plataforma !== 'win32') return false;
  // Windows antigo sem tar.exe: o Expand-Archive do PowerShell. Caminhos vão por variável, nunca no comando.
  const ps = spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', 'Expand-Archive -LiteralPath $env:LS_ARQ -DestinationPath $env:LS_DEST -Force'], {
    stdio: 'ignore', env: { ...process.env, LS_ARQ: arquivo, LS_DEST: pasta },
  });
  return ps.status === 0;
}

/**
 * Instala o whisper-server desta máquina. Mac: Homebrew. Windows e Linux: o pacote oficial fixo,
 * conferido. Devolve { ok, binario } ou { ok: false, erro }.
 */
export async function instalarWhisper({ pasta, plataforma = process.platform, arquitetura = process.arch, log = console.log, fetchImpl = fetch, pacotes = PACOTES } = {}) {
  if (plataforma === 'darwin') {
    if (!acharNoPath('brew')) return { ok: false, erro: 'no Mac o Whisper vem pelo Homebrew, que não está instalado (brew.sh)' };
    log('Instalando o whisper-cpp pelo Homebrew…');
    if (spawnSync('brew', ['install', 'whisper-cpp'], { stdio: 'inherit' }).status !== 0) return { ok: false, erro: 'a instalação do whisper-cpp pelo Homebrew falhou' };
    const binario = acharNoPath('whisper-server');
    return binario ? { ok: true, binario } : { ok: false, erro: 'o Homebrew instalou, mas o whisper-server não apareceu no PATH' };
  }
  const pacote = pacotes[`${plataforma}-${arquitetura}`];
  if (!pacote) return { ok: false, erro: `não há pacote oficial do Whisper para ${plataforma}-${arquitetura}; instale o whisper.cpp e informe o caminho do whisper-server em reuniao_whisper no ~/.legalsquad/config.json` };
  const zip = join(pasta, pacote.arquivo);
  log(`Baixando o Whisper oficial (${pacote.arquivo}, versão ${VERSAO_WHISPER}, cerca de 10 MB)…`);
  await baixar(`${BASE}/${pacote.arquivo}`, zip, { sha256: pacote.sha256, log, fetchImpl });
  // Instalação anterior pela metade não se mistura com a nova.
  for (const nome of readdirSync(pasta)) if (nome !== pacote.arquivo) rmSync(join(pasta, nome), { recursive: true, force: true });
  if (!extrair(zip, pasta, plataforma)) return { ok: false, erro: `não consegui abrir ${pacote.arquivo}` };
  rmSync(zip, { force: true });
  const binario = join(pasta, pacote.servidor);
  if (!existsSync(binario)) return { ok: false, erro: `o pacote não trouxe ${pacote.servidor}` };
  if (plataforma !== 'win32') chmodSync(binario, 0o755);
  return { ok: true, binario };
}
