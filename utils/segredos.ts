import {pbkdf2Async} from "@noble/hashes/pbkdf2";
import {sha256} from "@noble/hashes/sha2";
import {bytesToHex, hexToBytes} from "@noble/hashes/utils";

// Senhas e PIN nunca se guardam em claro: pbkdf2-sha256$<iteracoes>$<sal>$<hash>.
// As iteracoes vao no valor guardado, para se poderem subir sem invalidar as contas existentes.
const PREFIXO = "pbkdf2-sha256";
const ITERACOES = 20000;

export const estaProtegido = (guardado: unknown): boolean =>
  typeof guardado === "string" && guardado.startsWith(`${PREFIXO}$`);

// Bytes UTF-8 sem TextEncoder: a biblioteca usa-o para texto e nem todos os motores JS o garantem.
const emBytes = (texto: string): Uint8Array =>
  Uint8Array.from(unescape(encodeURIComponent(texto)), (c) => c.charCodeAt(0));

const derivar = (segredo: string, sal: Uint8Array, iteracoes: number) =>
  pbkdf2Async(sha256, emBytes(segredo), sal, {c: iteracoes, dkLen: 32});

export const proteger = async (segredo: string): Promise<string> => {
  const sal = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const hash = await derivar(segredo, sal, ITERACOES);

  return [PREFIXO, ITERACOES, bytesToHex(sal), bytesToHex(hash)].join("$");
};

export const conferir = async (segredo: string, guardado: unknown): Promise<boolean> => {
  if (!estaProtegido(guardado)) {
    // Conta da 1.0.0 que a migracao ainda nao apanhou.
    return typeof guardado === "string" && guardado !== "" && guardado === segredo;
  }
  const [, iteracoes, sal, hash] = (guardado as string).split("$");

  return bytesToHex(await derivar(segredo, hexToBytes(sal), Number(iteracoes))) === hash;
};
