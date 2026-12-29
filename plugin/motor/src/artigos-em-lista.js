// Os artigos de lei que a pesquisa jurídica do run escreve em lista, na forma compacta que a tabela de
// conferência usa: "CPC 326, 327 § 3º, 497 e 537", "CC 854, 422, 423, 113 § 1º III e IV, 421" e
// "arts. 53 III a e IV a, 139 IV, 292 V VI VIII, 297 do CPC". O extrator do hook de citações lê a lista
// até o primeiro dispositivo com parágrafo ou inciso e para ali, o que basta para a peça (que escreve
// "art. 297 do CPC") e não basta para a pesquisa. Medido na bancada do plano "mais solto" (11/12/2026,
// petição inicial cível): o `citacoes-pendentes --previa` acusou sete artigos do CPC e do CC como "não
// abertos pela pesquisa", e a tabela da pesquisa os trazia como conferidos.
//
// Só completa o conjunto do que a pesquisa abriu, para o pré-voo não dar falso alarme: o Citation Gate
// continua conferindo cada citação da peça, pelo hook, como antes.
//
// A lógica vive no bloco abaixo, copiado VERBATIM para `scripts/squad-state.mjs` e
// `templates/scripts/squad-state.mjs` (guardado por `sync-blocos`).

// >>> artigos-em-lista:begin
/** As siglas de código que a lista compacta usa, com o nome canônico do hook de citações. */
const SIGLAS_DA_LISTA = { cf: 'cf', crfb: 'cf', cpc: 'cpc', ncpc: 'cpc', cpp: 'cpp', clt: 'clt', cdc: 'cdc', ctn: 'ctn', ctb: 'ctb', cp: 'cp', cpb: 'cp', cc: 'cc', ccb: 'cc', ce: 'ce', lep: 'lep', eca: 'eca', lindb: 'lindb', adct: 'adct' };
/** O código por extenso, como a pesquisa às vezes o escreve. */
const CODIGOS_POR_EXTENSO = [
  [/^c[oó]digo de processo civil$/i, 'cpc'], [/^c[oó]digo de processo penal$/i, 'cpp'], [/^c[oó]digo civil$/i, 'cc'],
  [/^c[oó]digo penal$/i, 'cp'], [/^c[oó]digo de defesa do consumidor$/i, 'cdc'], [/^c[oó]digo tribut[aá]rio nacional$/i, 'ctn'],
  [/^consolida[cç][aã]o das leis do trabalho$/i, 'clt'], [/^constitui[cç][aã]o (?:federal|da rep[uú]blica)$/i, 'cf'],
];
const SIGLA_RX = Object.keys(SIGLAS_DA_LISTA).sort((a, b) => b.length - a.length).join('|');
const EXTENSO_RX = 'C[óo]digo de Processo Civil|C[óo]digo de Processo Penal|C[óo]digo Civil|C[óo]digo Penal|C[óo]digo de Defesa do Consumidor|C[óo]digo Tribut[áa]rio Nacional|Consolida[çc][ãa]o das Leis do Trabalho|Constitui[çc][ãa]o (?:Federal|da Rep[úu]blica)';
const LEI_RX = 'Lei(?:\\s+Complementar)?\\s*(?:n[º°o.]*\\s*)?(\\d{1,2}\\.?\\d{3})\\s*\\/\\s*(\\d{2,4})';

function diplomaDaLista(sigla, extenso) {
  if (sigla) return SIGLAS_DA_LISTA[sigla.toLowerCase()] || null;
  const e = String(extenso || '').replace(/\s+/g, ' ').trim();
  const achado = CODIGOS_POR_EXTENSO.find(([rx]) => rx.test(e));
  return achado ? achado[1] : null;
}

/**
 * Os números de artigo de um trecho de lista ("326, 327 § 3º, 497 e 537"; "53 III a e IV a, 139 IV"). O
 * número depois de "§" ou "§§" é parágrafo, e os ordinais que o seguem na mesma série também ("§§ 2º e 3º");
 * o número com barra é de lei ou de ano, não de artigo.
 */
function numerosDeArtigoDaLista(trecho) {
  const s = String(trecho || '');
  const out = [];
  let paragrafo = false;
  const rx = /(§§?|par[aá]grafo)|(\d[\d.]*\d|\d)(\s*[º°o](?![a-z]))?/gi;
  let m;
  while ((m = rx.exec(s)) !== null) {
    if (m[1]) { paragrafo = true; continue; }
    const depois = s.slice(m.index + m[0].length);
    // Número com barra (lei, ano, conflito de competência "205.757/DF") ou colado à barra não é artigo.
    if (/^\s*\//.test(depois) || s.slice(Math.max(0, m.index - 1), m.index) === '/') { paragrafo = false; continue; }
    const ordinal = Boolean(m[3]);
    if (paragrafo && ordinal) continue;
    paragrafo = false;
    const bruto = m[2].replace(/\.$/, '');
    // O artigo de quatro dígitos se escreve com ponto ("1.694"); "1988" solto é ano.
    if (!bruto.includes('.') && bruto.length === 4) continue;
    if (bruto.includes('.') && !/^\d{1,3}(?:\.\d{3})+$/.test(bruto)) continue;
    const n = bruto.replace(/\./g, '');
    if (!n || n.length > 4 || Number(n) === 0) continue;
    out.push(n);
  }
  return out;
}

/**
 * Os artigos de lei de um texto escritos em lista, como `{ diploma, numeroLei, artigo }` (a mesma chave do
 * hook de citações: a sigla canônica do código, ou `lei` com o número e o ano). Duas formas: o diploma antes
 * ("CPC 326, 327 § 3º, 497 e 537"; "CC, arts. 186 e 927"; "Lei 6.932/1981, art. 1º §§ 3º e 4º") e o diploma
 * depois ("arts. 53 III a e IV a, 139 IV, 297 do CPC"). A lista vai até o ponto-e-vírgula, a barra da
 * tabela, o parêntese, a quebra de linha ou o próximo diploma.
 */
function artigosDeLeiEmLista(texto) {
  const t = String(texto || '');
  const vistos = new Set();
  const out = [];
  const guardar = (diploma, numeroLei, numeros) => {
    if (!diploma) return;
    for (const artigo of numeros) {
      const k = `${diploma}|${numeroLei}|${artigo}`;
      if (vistos.has(k)) continue;
      vistos.add(k);
      out.push({ diploma, numeroLei, artigo });
    }
  };
  const FIM = `(?=[;|()\\n]|\\.\\s|\\.$|$|\\b(?:${SIGLA_RX})\\b(?!\\s*\\d+\\s*\\/)|\\bLei\\b|\\b(?:d[oa]s?|e)\\s+(?:${EXTENSO_RX}))`;
  // O diploma antes da lista.
  const antes = new RegExp(`(?<![\\w/])(?:(${SIGLA_RX})|(${EXTENSO_RX})|${LEI_RX})(?![\\w])\\s*,?\\s*(?:arts?\\.?|artigos?)?\\s*(\\d[^;|()\\n]*?)${FIM}`, 'gi');
  let m;
  while ((m = antes.exec(t)) !== null) {
    const sigla = m[1] && m[1] === m[1].toUpperCase() ? m[1] : null;
    if (m[1] && !sigla) continue;
    const diploma = m[3] ? 'lei' : diplomaDaLista(sigla, m[2]);
    const numeroLei = m[3] ? `${m[3].replace(/\D/g, '')}/${m[4]}` : '';
    guardar(diploma, numeroLei, numerosDeArtigoDaLista(m[5]));
  }
  // O diploma depois da lista: "arts. 53 III a e IV a, 139 IV, 297 do CPC".
  const depois = new RegExp(`\\barts?\\.?\\s*(\\d[^;|()\\n]{0,400}?)\\s*,?\\s*\\bd[oa]s?\\s+(?:(${SIGLA_RX})(?![\\w])|(${EXTENSO_RX})|${LEI_RX})`, 'gi');
  while ((m = depois.exec(t)) !== null) {
    const sigla = m[2] && m[2] === m[2].toUpperCase() ? m[2] : null;
    if (m[2] && !sigla) continue;
    const diploma = m[4] ? 'lei' : diplomaDaLista(sigla, m[3]);
    const numeroLei = m[4] ? `${m[4].replace(/\D/g, '')}/${m[5]}` : '';
    guardar(diploma, numeroLei, numerosDeArtigoDaLista(m[1]));
  }
  return out;
}
// <<< artigos-em-lista:end

export { artigosDeLeiEmLista, numerosDeArtigoDaLista };
