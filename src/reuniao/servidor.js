// Servidor local da gravação de reunião: SÓ captura e transcrição. Ata, pendências e o que vira
// peça são feitos na conversa com o LegalSquad, com o profissional.
// Só 127.0.0.1, uma ficha por execução, nada de texto da reunião no log.
//
// Duas travas contra outra página do navegador falar com este servidor:
//   - toda rota /api exige o cabeçalho X-Reuniao-Ficha. Cabeçalho próprio força preflight CORS,
//     que este servidor não responde, então página de outra origem não consegue mandar nem ler;
//   - o Host tem de ser 127.0.0.1 ou localhost na porta certa (contra DNS rebinding).
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { carregarChave } from './cofre.js';
import { configReuniao } from './config.js';
import { Sessao, codigoValido, listarReunioes } from './sessao.js';
import { montarVocabulario } from './vocabulario.js';
import { Transcritor } from './transcritor.js';
import { AudioDoSistema, sistemaNativoDisponivel } from './audio-sistema.js';
import { deBuffer } from './audio.js';

const UI = join(dirname(fileURLToPath(import.meta.url)), 'ui');
const LIMITE_PEDACO = 8 * 1024 * 1024;

function lerCorpo(req, limite) {
  return new Promise((ok, falha) => {
    const partes = [];
    let n = 0;
    req.on('data', (c) => {
      n += c.length;
      if (n > limite) { falha(new Error('corpo grande demais')); req.destroy(); return; }
      partes.push(c);
    });
    req.on('end', () => ok(Buffer.concat(partes)));
    req.on('error', falha);
  });
}

function json(res, status, corpo) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(corpo));
}

export function criarServidor({ config = configReuniao(), transcritor, ficha = randomBytes(16).toString('hex'), sistemaNativo = sistemaNativoDisponivel(), novoAudioDoSistema = () => new AudioDoSistema() } = {}) {
  const chave = carregarChave(config.chave);
  const tr = transcritor || new Transcritor({
    modelo: config.modelo,
    binario: config.whisper,
    porta: config.portaWhisper,
    idioma: config.idioma,
    vocabulario: montarVocabulario(config.vocabulario),
  });
  const sessoes = new Map();
  const sistemas = new Map(); // código da reunião › captador do som do sistema (Mac, sem tela)
  let porta = 0;

  const sessao = (codigo) => {
    if (!codigoValido(codigo)) return null;
    if (!sessoes.has(codigo)) {
      try { sessoes.set(codigo, Sessao.abrir({ raiz: config.reunioes, codigo, chave, transcritor: tr })); } catch { return null; }
    }
    return sessoes.get(codigo);
  };

  const servidor = createServer(async (req, res) => {
    try {
      const host = String(req.headers.host || '');
      if (host !== `127.0.0.1:${porta}` && host !== `localhost:${porta}`) return json(res, 421, { erro: 'host recusado' });
      const url = new URL(req.url, `http://${host}`);
      const p = url.pathname;

      if (req.method === 'GET' && (p === '/' || p === '/index.html')) {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
        // A ficha vai embutida na página: outra origem não lê a resposta (sem CORS), e o Host já foi conferido.
        return res.end(readFileSync(join(UI, 'index.html'), 'utf8').replace('__FICHA__', ficha));
      }
      if (req.method === 'GET' && p === '/captura-worklet.js') {
        res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' });
        return res.end(readFileSync(join(UI, 'captura-worklet.js')));
      }
      if (!p.startsWith('/api/')) return json(res, 404, { erro: 'não encontrado' });
      if (req.headers['x-reuniao-ficha'] !== ficha) return json(res, 403, { erro: 'ficha ausente ou inválida' });

      if (req.method === 'GET' && p === '/api/estado') {
        return json(res, 200, { transcricao: tr.diagnostico(), sistema_nativo: sistemaNativo, reunioes: listarReunioes(config.reunioes).slice(0, 20) });
      }
      if (req.method === 'POST' && p === '/api/reunioes') {
        const corpo = JSON.parse((await lerCorpo(req, 4096)).toString('utf8') || '{}');
        if (corpo.aviso !== true) return json(res, 400, { erro: 'registre que os participantes foram avisados antes de gravar' });
        await tr.iniciar();
        const s = Sessao.criar({ raiz: config.reunioes, chave, transcritor: tr, aviso: true });
        sessoes.set(s.codigo, s);
        let sistema = null;
        if (corpo.sistema === true && sistemaNativo) {
          const cap = novoAudioDoSistema();
          if (await cap.pronto) { sistemas.set(s.codigo, cap); sistema = 'ok'; } else { cap.parar(); sistema = `erro: ${cap.erro || 'o captador não abriu'}`; }
        }
        return json(res, 201, { ...s.estado(), ...(sistema ? { sistema } : {}) });
      }
      const m = p.match(/^\/api\/reunioes\/([^/]+)(?:\/(audio|encerrar))?$/);
      if (!m) return json(res, 404, { erro: 'não encontrado' });
      const s = sessao(m[1]);
      if (!s) return json(res, 404, { erro: 'reunião não encontrada' });

      if (req.method === 'GET' && !m[2]) return json(res, 200, s.estado(Number(url.searchParams.get('desde') || 0)));
      if (req.method === 'POST' && m[2] === 'audio') {
        let corpo = await lerCorpo(req, LIMITE_PEDACO);
        const cap = sistemas.get(s.codigo);
        if (cap && s.meta.estado === 'gravando') {
          const pcm = deBuffer(corpo);
          cap.misturar(pcm.subarray(0, pcm.length - (pcm.length % 2)));
          corpo = Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength);
        }
        const r = s.receber(Number(url.searchParams.get('seq')), corpo);
        return json(res, r.ok ? 200 : 409, r);
      }
      if (req.method === 'POST' && m[2] === 'encerrar') {
        sistemas.get(s.codigo)?.parar(); sistemas.delete(s.codigo);
        return json(res, 200, await s.encerrar());
      }
      return json(res, 405, { erro: 'método não permitido' });
    } catch (e) {
      // Mensagem de erro é do código, nunca do conteúdo: a transcrição não chega aqui.
      return json(res, 500, { erro: e.message });
    }
  });

  return {
    ficha,
    transcritor: tr,
    servidor,
    ouvir: (p = 0) => new Promise((ok, falha) => {
      servidor.once('error', falha);
      servidor.listen(p, '127.0.0.1', () => { porta = servidor.address().port; ok(porta); });
    }),
    fechar: async () => {
      for (const cap of sistemas.values()) cap.parar();
      sistemas.clear();
      for (const s of sessoes.values()) if (s.meta.estado === 'gravando') await s.encerrar();
      tr.parar();
      await new Promise((ok) => servidor.close(() => ok()));
    },
  };
}
