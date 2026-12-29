// Cifra em repouso do áudio e da transcrição: AES-256-GCM, um IV novo por arquivo.
// Formato: "LSR1" (4 bytes) · IV (12) · tag (16) · texto cifrado. O cabeçalho deixa um arquivo
// cifrado reconhecível e faz a decifra falhar alto se alguém apontar para outra coisa.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const MAGIA = Buffer.from('LSR1');

/** Lê a chave; cria uma nova (0600) só se não existir. Chave perdida = gravações ilegíveis. */
export function carregarChave(caminho) {
  if (existsSync(caminho)) {
    const chave = readFileSync(caminho);
    if (chave.length !== 32) throw new Error(`chave das reuniões inválida em ${caminho}`);
    return chave;
  }
  mkdirSync(dirname(caminho), { recursive: true });
  const chave = randomBytes(32);
  writeFileSync(caminho, chave, { mode: 0o600 });
  chmodSync(caminho, 0o600);
  return chave;
}

export function cifrar(chave, dados) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', chave, iv);
  const corpo = Buffer.concat([c.update(dados), c.final()]);
  return Buffer.concat([MAGIA, iv, c.getAuthTag(), corpo]);
}

export function decifrar(chave, blob) {
  if (blob.length < 32 || !blob.subarray(0, 4).equals(MAGIA)) throw new Error('arquivo não é do cofre do LegalSquad');
  const d = createDecipheriv('aes-256-gcm', chave, blob.subarray(4, 16));
  d.setAuthTag(blob.subarray(16, 32));
  return Buffer.concat([d.update(blob.subarray(32)), d.final()]);
}

/** Grava cifrado de forma atômica (tmp + rename): uma queda no meio não deixa arquivo truncado. */
export function gravarCifrado(chave, caminho, dados) {
  mkdirSync(dirname(caminho), { recursive: true });
  const tmp = `${caminho}.tmp`;
  writeFileSync(tmp, cifrar(chave, Buffer.isBuffer(dados) ? dados : Buffer.from(dados)), { mode: 0o600 });
  renameSync(tmp, caminho);
}

export function lerCifrado(chave, caminho) {
  return decifrar(chave, readFileSync(caminho));
}
