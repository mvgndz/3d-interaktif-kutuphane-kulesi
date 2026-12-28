import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";

// OWASP'ın scrypt önerisi (N=2^15, r=8, p=3; işlem başına yaklaşık 32 MB).
const SCRYPT = { N: 2 ** 15, r: 8, p: 3, keyLength: 32 } as const;

function derive(password: string, salt: Buffer, options: { N: number; r: number; p: number; keyLength: number }) {
  const params: ScryptOptions = { N: options.N, r: options.r, p: options.p, maxmem: 256 * options.N * options.r };
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password.normalize("NFKC"), salt, options.keyLength, params, (error, key) => (error ? reject(error) : resolve(key)));
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, SCRYPT);
  return ["scrypt", SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString("base64"), key.toString("base64")].join("$");
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, n, r, p, salt, hash] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64");
  const actual = await derive(password, Buffer.from(salt, "base64"), { N: Number(n), r: Number(r), p: Number(p), keyLength: expected.length });
  return timingSafeEqual(actual, expected);
}

let dummyHash: Promise<string> | undefined;
/** Kayıtlı olmayan e-postada da aynı süreyi harcar; hesap varlığı süre farkından anlaşılmaz. */
export async function burnPasswordCheck(password: string): Promise<void> {
  dummyHash ??= hashPassword("masterstore-zamanlama-dengesi");
  await verifyPassword(password, await dummyHash);
}

export const randomToken = () => randomBytes(32).toString("base64url");
export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(sha256(a));
  const right = Buffer.from(sha256(b));
  return timingSafeEqual(left, right);
}

const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
/** Telefonda okunabilir kod; 0/O ve 1/I/L karışmaz. */
export const randomCode = (length: number) =>
  Array.from({ length }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
