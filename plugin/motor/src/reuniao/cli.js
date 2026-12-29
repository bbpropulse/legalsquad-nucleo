// `legalsquad reuniao`: grava e transcreve uma reunião, localmente, com dois canais (o microfone e o
// som do computador, para pegar também quem fala pelo Meet, Zoom ou Teams).
//   legalsquad reuniao [--porta N]                 abre a página de gravação (Ctrl+C encerra)
//   legalsquad reuniao --preparar                  confere (e instala, com --instalar) o Whisper local
//   legalsquad reuniao --listar                    reuniões gravadas neste projeto (só metadados)
//   legalsquad reuniao --transcricao <codigo|ultima>    o texto da reunião, para a sessão do LegalSquad trabalhar
//   legalsquad reuniao --acompanhar <codigo|ultima> [--desde N] [--minimo 60] [--espera 180]
//        espera fala nova e devolve só os trechos novos, para a sessão acompanhar a reunião
//   legalsquad reuniao --exportar <codigo> --saida <pasta>   áudio .wav + texto, em claro, onde o profissional mandar
//   legalsquad reuniao --descartar-audio <codigo>  a ata está pronta: o áudio vai para a Lixeira; o texto fica
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { carregarChave } from './cofre.js';
import { MODELO_PADRAO, PORTA_PADRAO, configReuniao } from './config.js';
import { ROTULO, Sessao, codigoValido, listarReunioes } from './sessao.js';
import { criarServidor } from './servidor.js';
import { Transcritor } from './transcritor.js';
import { SHA256_MODELO, baixar, instalarWhisper } from './whisper.js';

const URL_MODELO = `https://huggingface.co/ggerganov/whisper.cpp/resolve/main/${MODELO_PADRAO}`;
const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));
const mmss = (x) => `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(Math.floor(x % 60)).padStart(2, '0')}`;

/**
 * Espera fala nova numa reunião em gravação e devolve só os trechos depois de `desde` (na ordem
 * em que chegaram). Volta quando os trechos novos somam `minimo` segundos de fala, quando a
 * reunião é encerrada ou quando `espera` segundos passam. `codigo` 'ultima' pega a reunião em
 * gravação mais recente.
 */
export async function acompanhar({ config, codigo, desde = 0, minimo = 60, espera = 180, intervalo = 3000, agora = Date.now }) {
  const chave = carregarChave(config.chave);
  if (codigo === 'ultima') {
    const viva = listarReunioes(config.reunioes).find((m) => m.estado === 'gravando');
    if (!viva) return { ok: false, erro: `nenhuma reunião em gravação em ${config.reunioes}` };
    codigo = viva.codigo;
  }
  if (!codigoValido(codigo)) return { ok: false, erro: `código inválido: ${codigo}` };
  const limite = agora() + espera * 1000;
  for (;;) {
    const s = Sessao.abrir({ raiz: config.reunioes, codigo, chave, transcritor: null });
    const novos = s.trechos.slice(desde);
    const fala = novos.filter((t) => !t.eco).reduce((n, t) => n + Math.max(0, (t.fim_s ?? t.inicio_s) - t.inicio_s), 0);
    const encerrada = s.meta.estado !== 'gravando';
    if (encerrada || fala >= minimo || agora() >= limite) {
      return { ok: true, codigo, estado: s.meta.estado, novos: novos.filter((t) => !t.eco), desde, proximo: s.trechos.length, esgotou: !encerrada && fala < minimo };
    }
    await dormir(intervalo);
  }
}

/**
 * O que falta para transcrever nesta máquina e, com `instalar`, instala: o Whisper (Homebrew no Mac;
 * pacote oficial conferido no Windows e no Linux) e o modelo (conferido pelo sha256).
 */
export async function preparar({ config, instalar = false, log = console.log, fetchImpl = fetch, plataforma = process.platform, arquitetura = process.arch }) {
  let binario = config.whisper;
  let faltas = new Transcritor({ modelo: config.modelo, porta: config.portaWhisper, binario }).diagnostico();
  if (!faltas.length) {
    log(`Pronto para gravar reuniões. Modelo: ${config.modelo}`);
    return { ok: true };
  }
  if (!instalar) {
    log(`Falta para transcrever: ${faltas.join(' e ')}.`);
    log(`Para instalar (o modelo tem cerca de 550 MB${plataforma === 'darwin' ? '; o Whisper vem pelo Homebrew' : ''}): legalsquad reuniao --preparar --instalar`);
    return { ok: false, faltas };
  }
  if (faltas.some((f) => f.includes('whisper-server'))) {
    const r = await instalarWhisper({ pasta: config.pastaWhisper, plataforma, arquitetura, log, fetchImpl });
    if (!r.ok) { log(`Não consegui instalar o Whisper: ${r.erro}.`); return { ok: false, faltas: [r.erro] }; }
    binario = r.binario;
  }
  if (!existsSync(config.modelo)) {
    log(`Baixando o modelo do Whisper (${MODELO_PADRAO}, cerca de 550 MB) para ${dirname(config.modelo)}…`);
    try {
      await baixar(URL_MODELO, config.modelo, { sha256: SHA256_MODELO[MODELO_PADRAO], log, fetchImpl });
    } catch (e) {
      log(`O download do modelo falhou: ${e.message}.`);
      return { ok: false, faltas: ['modelo do Whisper (o download falhou)'] };
    }
  }
  faltas = new Transcritor({ modelo: config.modelo, porta: config.portaWhisper, binario }).diagnostico();
  log(faltas.length ? `Ainda falta: ${faltas.join(' e ')}.` : 'Pronto para gravar reuniões.');
  return { ok: !faltas.length, faltas, binario };
}

export async function reuniaoCli(argumentos, values = {}) {
  const config = configReuniao();
  const chave = () => carregarChave(config.chave);
  const abrir = (c) => {
    // 'ultima': a reunião mais recente, gravando ou encerrada (o código traz data e hora).
    if (c === 'ultima') {
      const recente = listarReunioes(config.reunioes)[0];
      if (!recente) throw new Error(`nenhuma reunião em ${config.reunioes}`);
      c = recente.codigo;
    }
    if (!codigoValido(c)) throw new Error(`código inválido: ${c}`);
    return Sessao.abrir({ raiz: config.reunioes, codigo: c, chave: chave(), transcritor: null });
  };

  if (values.preparar) {
    const r = await preparar({ config, instalar: values.instalar === true });
    return r.ok ? { success: true } : { success: false, error: `falta ${r.faltas.join(' e ')}` };
  }

  if (values.listar) {
    const lista = listarReunioes(config.reunioes);
    if (!lista.length) console.log(`Nenhuma reunião gravada em ${config.reunioes}.`);
    for (const m of lista) console.log(`${m.codigo}  ${m.estado}  ${m.duracao_s ?? '?'} s${m.online_captado ? '  com som do computador' : ''}  ${m.criada_em || ''}`);
    return { success: true };
  }

  // O texto sai na saída padrão, para a sessão do profissional; nunca vai para arquivo nem log.
  if (values.transcricao) {
    const s = abrir(String(values.transcricao));
    const { texto } = s.exportar({ semAudio: true });
    console.log(`REUNIAO ${s.codigo} · ${s.meta.estado} · ${s.meta.duracao_s ?? '?'} s${s.meta.online_captado ? ' · sala e online' : ' · só microfone'}`);
    console.log(texto || '(ainda sem fala transcrita)');
    return { success: true };
  }

  // Saída curta e estável, para a sessão ler a cada volta e relançar com --desde <proximo>.
  if (values.acompanhar) {
    const num = (v, d) => (v === undefined ? d : Math.max(0, Number(v) || 0));
    const r = await acompanhar({ config, codigo: String(values.acompanhar), desde: num(values.desde, 0), minimo: num(values.minimo, 60), espera: num(values.espera, 180) });
    if (!r.ok) return { success: false, error: r.erro };
    console.log(`REUNIAO ${r.codigo} · ${r.estado}`);
    const duas = new Set(r.novos.map((t) => t.fonte)).size > 1;
    for (const t of [...r.novos].sort((a, b) => a.inicio_s - b.inicio_s)) console.log(`[${mmss(t.inicio_s)}] ${duas || t.fonte === 'online' ? `${ROTULO[t.fonte] || t.fonte}: ` : ''}${t.texto}`);
    if (!r.novos.length) console.log('(sem fala nova)');
    console.log(r.estado === 'gravando' ? `PROXIMO --desde ${r.proximo}` : 'FIM reunião encerrada');
    return { success: true };
  }

  if (values.exportar) {
    if (!values.saida) return { success: false, error: 'diga onde gravar: --saida <pasta>' };
    const s = abrir(String(values.exportar));
    const { wav, texto } = s.exportar();
    const dir = resolve(String(values.saida));
    mkdirSync(dir, { recursive: true });
    if (wav) writeFileSync(join(dir, `${s.codigo}.wav`), wav);
    writeFileSync(join(dir, `${s.codigo}.txt`), texto + '\n');
    console.log(`Exportado em claro para ${dir}: ${wav ? `${s.codigo}.wav (canal esquerdo: microfone; direito: computador) e ` : ''}${s.codigo}.txt. Apague quando terminar.`);
    return { success: true };
  }

  if (values['descartar-audio']) {
    const s = abrir(String(values['descartar-audio']));
    const r = s.descartarAudio();
    if (!r.ok) return { success: false, error: r.erro };
    console.log(r.lixeira ? `Áudio da reunião ${s.codigo} retirado do projeto, ainda cifrado, para ${r.lixeira}. A transcrição fica.` : 'Não havia áudio a descartar.');
    return { success: true };
  }

  const porta = Number(values.porta || argumentos[0] || PORTA_PADRAO);
  const app = criarServidor({ config });
  const real = await app.ouvir(porta);
  const diag = app.transcritor.diagnostico();
  console.log(`Gravação da reunião: http://127.0.0.1:${real}/  (abra no Chrome)`);
  console.log('A página só grava e transcreve. Ata, pendências e peças são feitas na conversa com o LegalSquad.');
  console.log(`Gravações cifradas em ${config.reunioes}`);
  if (config.origem !== 'projeto') {
    console.log('Aviso: esta pasta não é um projeto LegalSquad; as reuniões ficam na pasta da máquina. '
      + 'Abra a gravação dentro do projeto para gravá-las em <projeto>/reunioes/.');
  }
  if (diag.length) console.log(`Atenção, transcrição indisponível: falta ${diag.join(' e ')}. Rode: legalsquad reuniao --preparar --instalar`);
  const sair = async () => { await app.fechar(); process.exit(0); };
  process.on('SIGINT', sair);
  process.on('SIGTERM', sair);
  await new Promise(() => {});
}
