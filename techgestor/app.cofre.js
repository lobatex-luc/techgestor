/* ---------------------- tela: cofre ---------------------- */
function vaultConfigured() {
  return !!(DB.settings.vault || DB.settings.pin);
}
/* Senha em claro só enquanto o cofre está desbloqueado, na memória. */
function secretOf(cred) {
  if (!cred) return '';
  if (S.secrets[cred.id] != null) return S.secrets[cred.id];
  return cred.password || '';
}
function lockVault() {
  S.vault = false;
  S.pin = '';
  S.key = null;
  S.secrets = {};
  S.shown.clear();
}
/* Bloqueio progressivo do teclado: cinco erros seguidos pedem espera,
   que dobra a cada erro extra (até 16 minutos). */
const VAULT_MAX_TRIES = 5;
const VAULT_LOCK_MS = 60000;
function lockWaitMs() {
  return Math.max(0, Number(DB.settings.pinLockUntil || 0) - Date.now());
}
function registerVaultFail() {
  const fails = (Number(DB.settings.pinFails) || 0) + 1;
  DB.settings.pinFails = fails;
  if (fails >= VAULT_MAX_TRIES) {
    const extra = fails - VAULT_MAX_TRIES;
    DB.settings.pinLockUntil = Date.now() + VAULT_LOCK_MS * Math.pow(2, Math.min(extra, 4));
  }
  persist();
}
function clearVaultFails() {
  if (DB.settings.pinFails || DB.settings.pinLockUntil) {
    DB.settings.pinFails = 0;
    DB.settings.pinLockUntil = 0;
    persist();
  }
}
async function loadSecrets(key) {
  const out = {};
  for (let i = 0; i < DB.creds.length; i++) {
    const cred = DB.creds[i];
    if (!cred.enc) continue;
    try {
      out[cred.id] = await decryptText(key, cred.enc);
    } catch (e) {
      out[cred.id] = '';
    }
  }
  S.secrets = out;
}
/* Guarda a senha: cifrada se houver chave, em texto puro só no modo
   de compatibilidade (WebView sem crypto.subtle). */
async function storePassword(cred, plain) {
  if (S.key && cryptoAvailable()) {
    cred.enc = await encryptText(S.key, plain);
    cred.password = '';
  } else {
    cred.enc = null;
    cred.password = plain;
  }
  S.secrets[cred.id] = plain;
}
/* Converte o cofre antigo (PIN + senhas em texto puro) para cifrado. */
async function migrateVault(pin) {
  const made = await createVault(pin);
  for (let i = 0; i < DB.creds.length; i++) {
    const cred = DB.creds[i];
    if (cred.enc) continue;
    const plain = cred.password || '';
    if (plain) await storePasswordWith(made.key, cred, plain);
  }
  DB.settings.vault = made.meta;
  DB.settings.pin = '';
  S.key = made.key;
  await loadSecrets(made.key);
  persist();
}
async function storePasswordWith(key, cred, plain) {
  cred.enc = await encryptText(key, plain);
  cred.password = '';
  S.secrets[cred.id] = plain;
}
/* Devolve true se abriu o cofre com o PIN. */
async function unlockVault(pin) {
  pin = String(pin || '');
  if (!vaultConfigured()) return false;
  if (lockWaitMs() > 0) return false;
  if (!DB.settings.vault) {
    if (DB.settings.pin !== pin) return false;
    if (!cryptoAvailable()) {
      S.secrets = {};
      DB.creds.forEach(c => { if (c.password) S.secrets[c.id] = c.password; });
      return true;
    }
    await migrateVault(pin);
    return true;
  }
  if (!cryptoAvailable()) return false;
  const key = await openVault(pin, DB.settings.vault);
  if (!key) return false;
  S.key = key;
  await loadSecrets(key);
  return true;
}
/* Troca o PIN recifrando todas as senhas com a chave nova. */
async function setVaultPin(pin) {
  const made = await createVault(pin);
  for (let i = 0; i < DB.creds.length; i++) {
    const cred = DB.creds[i];
    const plain = S.secrets[cred.id] != null ? S.secrets[cred.id] : (cred.password || '');
    if (cred.enc || plain) await storePasswordWith(made.key, cred, plain);
  }
  DB.settings.vault = made.meta;
  DB.settings.pin = '';
  S.key = made.key;
  clearVaultFails();
  await loadSecrets(made.key);
}

/* Quando o bloqueio por tentativas erradas termina, a tela se redesenha
   sozinha: sem isso os botões continuavam desabilitados para sempre. */
let lockWakeAt = 0;
setInterval(() => {
  if (!lockWakeAt || Date.now() < lockWakeAt) return;
  lockWakeAt = 0;
  if (!S.vault && S.tab === 'senhas' && currentScreen().name === 'senhas') render();
}, 1000);
function lockView() {
  const dots = [0, 1, 2, 3].map(i => `<span class="pindot ${i < S.pin.length ? 'on' : ''}"></span>`).join('');
  const wait = lockWaitMs();
  lockWakeAt = wait > 0 ? Date.now() + wait : 0;
  const locked = wait > 0;
  const hint = locked
    ? `Teclado bloqueado por ${Math.ceil(wait / 1000)} s — muitas tentativas erradas.`
    : vaultConfigured()
      ? 'Seu PIN nunca sai do aparelho: as senhas são cifradas com ele.'
      : 'Nenhum PIN definido ainda — abra Ajustes → Segurança do cofre.';
  const content = `
    <div class="vault-hero">
      <div class="vault-lock">${ico('lock')}</div>
      <h2>Cofre de senhas</h2>
      <p>Digite seu PIN de 4 dígitos para acessar as credenciais dos clientes.</p>
      <div class="pindots" role="status" aria-label="${S.pin.length} de 4 dígitos digitados">${dots}</div>
    </div>
    <div class="keypad">
      ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-act="pin-key" data-k="${n}" ${locked ? 'disabled' : ''}>${n}</button>`).join('')}
      <button data-act="pin-key" data-k="0" ${locked ? 'disabled' : ''}>0</button>
      <button class="plain" data-act="pin-del" aria-label="Apagar" ${locked ? 'disabled' : ''}>${ico('back')}</button>
    </div>
    <p class="hint center" style="margin-top:6px">${esc(hint)}</p>`;
  return shell({ title: 'Senhas', subtitle: 'Cofre protegido', actions: themeBtn() + confBtn() }, content);
}

function vaultView() {
  if (!S.vault) return lockView();
  const filter = S.q.credClient || '';
  S.listRender = () => {
    const q = (S.q.senhas || '').toLowerCase();
    const list = DB.creds.filter(p => {
      const cli = get.client(p.clientId);
      const matchesText = !q || [p.service, p.username, p.url, p.notes, cli ? cli.name : ''].join(' ').toLowerCase().includes(q);
      const matchesClient = !filter || p.clientId === filter;
      return matchesText && matchesClient;
    });
    if (!list.length) return emptyBox('Nenhuma credencial encontrada', 'Ajuste a busca ou cadastre uma nova senha.');
    return list.map(p => {
      const cli = get.client(p.clientId);
      return `<button class="li" data-act="open-cred" data-id="${p.id}">
          <div class="avatar">${ico('key')}</div>
          <div class="li-main"><strong>${esc(p.service)}</strong><span>${esc(cli ? cli.name : 'Sem cliente')} · ${esc(p.username)}</span></div>
          <span class="li-chev">${ico('right')}</span>
        </button>`;
    }).join('');
  };
  const chips = `<div class="chips">
      <button class="chip ${!filter ? 'on' : ''}" data-act="filter-cred" data-id="">Todos</button>
      ${DB.clients.map(c => `<button class="chip ${filter === c.id ? 'on' : ''}" data-act="filter-cred" data-id="${c.id}">${esc(c.name)}</button>`).join('')}
    </div>`;
  const mode = DB.settings.vault
    ? 'Cifradas com o seu PIN (AES-GCM).'
    : 'Sem criptografia neste aparelho — não guarde senhas críticas aqui.';
  const content = `
    <div class="alert ok">${ico('lockOpen')}<div><strong>Cofre desbloqueado</strong><span>${DB.creds.length} credenciais · ${mode}</span></div></div>
    <div class="searchbar">
      ${ico('search')}
      <input id="searchInput" data-key="senhas" aria-label="Buscar credencial" placeholder="Buscar serviço, usuário ou cliente" value="${esc(S.q.senhas || '')}" autocomplete="off">
    </div>
    ${chips}
    <div class="list" id="listHost">${S.listRender()}</div>
    <div class="btnrow">
      <button class="btn btn-primary" data-act="new-cred">${ico('plus')} Nova senha</button>
      <button class="btn btn-ghost" data-act="lock">${ico('lock')} Bloquear</button>
    </div>`;
  return shell({ title: 'Senhas', subtitle: 'Cofre de credenciais', actions: themeBtn() + confBtn() }, content);
}

function credView(id) {
  const p = get.cred(id);
  if (!p) return shell({ title: 'Credencial', back: true }, emptyBox('Credencial não encontrada', ''));
  const cli = get.client(p.clientId);
  const visible = S.shown.has(id);
  const pass = secretOf(p);
  const url = safeUrl(p.url);
  const content = `
    <div class="card profile">
      <div class="avatar lg">${ico('key')}</div>
      <h2>${esc(p.service)}</h2>
      <span class="badge">${esc(cli ? cli.name : 'Sem cliente')}</span>
    </div>
    <div class="card">
      <div class="cred-field">
        <div class="cf-main"><span>Usuário</span><strong>${esc(p.username || '—')}</strong></div>
        <button class="iconbtn sm" data-act="copy-text" data-val="${esc(p.username)}" aria-label="Copiar usuário">${ico('copy')}</button>
      </div>
      <div class="cred-field">
        <div class="cf-main"><span>Senha</span><strong class="mono">${visible ? esc(pass) : '••••••••••'}</strong></div>
        <button class="iconbtn sm" data-act="toggle-show" data-id="${p.id}" aria-label="Mostrar senha">${ico(visible ? 'eyeoff' : 'eye')}</button>
        <button class="iconbtn sm" data-act="copy-pass" data-id="${p.id}" aria-label="Copiar senha">${ico('copy')}</button>
      </div>
      <div class="cred-field">
        <div class="cf-main"><span>URL</span><strong>${esc(p.url || '—')}</strong></div>
        ${url ? `<a class="iconbtn sm" href="${esc(url)}" target="_blank" rel="noopener" aria-label="Abrir site">${ico('external')}</a>` : ''}
      </div>
      ${p.notes ? `<div class="cred-field"><div class="cf-main"><span>Observações</span><strong style="font-weight:500;font-size:13px">${esc(p.notes)}</strong></div></div>` : ''}
    </div>
    <div class="stack">
      <button class="btn btn-primary" data-act="edit-cred" data-id="${p.id}">${ico('edit')} Editar credencial</button>
      <button class="btn btn-danger-ghost" data-act="del-cred" data-id="${p.id}">${ico('trash')} Excluir</button>
    </div>
    <p class="hint center">${p.enc ? 'Senha cifrada neste aparelho.' : 'Senha sem criptografia neste aparelho.'}</p>`;
  return shell({ title: 'Detalhes da senha', subtitle: p.service, back: true }, content);
}

function credFormView(id) {
  const p = id ? get.cred(id) : null;
  const content = `
    <form class="form" data-form="cred" data-id="${p ? p.id : ''}">
      <label class="field"><span>Cliente</span><select class="input" name="clientId" required>${clientOptions(p ? p.clientId : '', false)}</select></label>
      ${field('Serviço / sistema', 'service', p ? p.service : '', 'required placeholder="Ex.: E-mail, roteador, prontuário"')}
      ${field('Usuário', 'username', p ? p.username : '', 'placeholder="usuario@email.com" autocomplete="off"')}
      <label class="field" for="passField">
        <span>Senha</span>
        <div style="display:flex;gap:7px">
          <input class="input" id="passField" type="password" name="password" value="${esc(p ? secretOf(p) : '')}" placeholder="••••••••" autocomplete="new-password" required>
          <button class="iconbtn" type="button" data-act="gen-pass" aria-label="Gerar senha forte" style="height:46px;width:46px">${ico('key')}</button>
        </div>
      </label>
      <label class="field"><span>Tamanho da senha gerada</span>
        <select class="input" id="passLen">
          <option value="12">12 caracteres</option>
          <option value="16" selected>16 caracteres</option>
          <option value="20">20 caracteres</option>
          <option value="24">24 caracteres</option>
        </select>
      </label>
      ${field('URL', 'url', p ? p.url : '', 'placeholder="https://..." inputmode="url"')}
      <label class="field"><span>Observações</span><textarea class="input" name="notes" placeholder="Informações de acesso, validade, responsáveis...">${esc(p ? p.notes : '')}</textarea></label>
      <div class="form-actions">
        <button class="btn btn-primary btn-lg" type="submit">${ico('check')} ${p ? 'Salvar alterações' : 'Salvar no cofre'}</button>
      </div>
    </form>`;
  return shell({ title: p ? 'Editar senha' : 'Nova senha', back: true }, content);
}

function genPassword(len) {
  const sets = ['abcdefghijkmnopqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789', '!@#$%&*?-_+='];
  const all = sets.join('');
  /* Amostragem sem viés de módulo */
  const rnd = n => {
    const limit = Math.floor(4294967296 / n) * n;
    const a = new Uint32Array(1);
    do {
      crypto.getRandomValues(a);
    } while (a[0] >= limit);
    return a[0] % n;
  };
  const out = sets.map(s => s[rnd(s.length)]);
  while (out.length < len) out.push(all[rnd(all.length)]);
  for (let i = out.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    const t = out[i]; out[i] = out[j]; out[j] = t;
  }
  return out.join('');
}
