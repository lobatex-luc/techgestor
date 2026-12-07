/* ============================================================
   Cofre cifrado: chave derivada do PIN com PBKDF2 + AES-GCM
   Nada de senha em texto puro no localStorage (quando o WebView
   oferece crypto.subtle, o que é o caso do Android 7+ atualizado).
   ============================================================ */

/* 600 mil iterações (referência OWASP 2023). O número fica gravado no
   próprio cofre (`meta.iter`), então cofres criados antes da 2.5.0
   continuam abrindo com as iterações antigas — só os novos usam este
   valor. O PIN de 4 dígitos continua sendo o limite real da proteção:
   o número de iterações encarece o ataque offline, não o substitui. */
const VAULT_ITER = 600000;
const VAULT_TOKEN = 'techgestor-cofre-v1';

function cryptoAvailable() {
  return !!(window.crypto && window.crypto.subtle && window.crypto.getRandomValues && window.TextEncoder);
}

function bytesToB64(bytes) {
  const arr = new Uint8Array(bytes);
  let s = '';
  for (let i = 0; i < arr.length; i += 4096) {
    s += String.fromCharCode.apply(null, arr.subarray(i, i + 4096));
  }
  return btoa(s);
}

function b64ToBytes(b64) {
  const bin = atob(String(b64 || ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function randomBytes(n) {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return a;
}

async function deriveVaultKey(pin, salt, iterations) {
  const base = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(String(pin)),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    /* Extraível só para a biometria guardar a chave no Keystore do aparelho. */
    true,
    ['encrypt', 'decrypt']
  );
}

async function encryptText(key, text) {
  const iv = randomBytes(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(String(text == null ? '' : text)));
  return { v: 1, iv: bytesToB64(iv), ct: bytesToB64(ct) };
}

async function decryptText(key, box) {
  if (!box || !box.iv || !box.ct) return '';
  const iv = b64ToBytes(box.iv);
  const ct = b64ToBytes(box.ct);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct);
  return new TextDecoder().decode(plain);
}

/* Cria um cofre novo: metadados com salt, iterações e um verificador
   (o próprio token cifrado), para validar o PIN sem guardá-lo. */
async function createVault(pin) {
  const salt = randomBytes(16);
  const key = await deriveVaultKey(pin, salt, VAULT_ITER);
  const check = await encryptText(key, VAULT_TOKEN);
  return {
    key,
    meta: { v: 1, iter: VAULT_ITER, salt: bytesToB64(salt), check }
  };
}

/* Devolve a chave se o PIN abrir o cofre, ou null. */
async function openVault(pin, meta) {
  if (!cryptoAvailable() || !meta || !meta.salt || !meta.check) return null;
  try {
    const key = await deriveVaultKey(pin, b64ToBytes(meta.salt), Number(meta.iter) || VAULT_ITER);
    const token = await decryptText(key, meta.check);
    return token === VAULT_TOKEN ? key : null;
  } catch (e) {
    return null;
  }
}

/* ---------------------- backup cifrado ---------------------- */
/* O arquivo exportado pode ser cifrado com uma senha independente do PIN.
   Sem a senha, o conteúdo não é legível nem pelo TechGestor. As iterações
   usadas vão gravadas no arquivo, então backups antigos continuam abrindo. */
const BACKUP_ITER = 600000;

function isEncryptedBackup(obj) {
  return !!obj && typeof obj === 'object' && Number(obj.enc) >= 1
    && !!obj.salt && !!obj.iv && !!obj.ct;
}

async function encryptBackup(json, password) {
  if (!cryptoAvailable()) throw new Error('sem-criptografia');
  const salt = randomBytes(16);
  const key = await deriveVaultKey(password, salt, BACKUP_ITER);
  const iv = randomBytes(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(String(json)));
  return {
    app: 'TechGestor',
    enc: 1,
    kdf: 'PBKDF2-SHA256',
    iter: BACKUP_ITER,
    salt: bytesToB64(salt),
    iv: bytesToB64(iv),
    ct: bytesToB64(ct),
    exportedAt: new Date().toISOString()
  };
}

/* Devolve o texto original ou lança erro (senha errada/arquivo alterado). */
async function decryptBackup(env, password) {
  if (!cryptoAvailable() || !isEncryptedBackup(env)) throw new Error('formato');
  const key = await deriveVaultKey(password, b64ToBytes(env.salt), Number(env.iter) || BACKUP_ITER);
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: b64ToBytes(env.iv) },
    key,
    b64ToBytes(env.ct)
  );
  return new TextDecoder().decode(plain);
}

/* Reimporta a chave bruta do cofre devolvida pela biometria. */
async function importVaultKeyB64(b64) {
  return crypto.subtle.importKey('raw', b64ToBytes(b64), { name: 'AES-GCM' }, true, ['encrypt', 'decrypt']);
}
