/* ---------------------- tela: cofre ---------------------- */
function lockView() {
  const dots = [0, 1, 2, 3].map(i => `<span class="pindot ${i < S.pin.length ? 'on' : ''}"></span>`).join('');
  const content = `
    <div class="vault-hero">
      <div class="vault-lock">${ico('lock')}</div>
      <h2>Cofre de senhas</h2>
      <p>Digite seu PIN de 4 dígitos para acessar as credenciais dos clientes.</p>
      <div class="pindots">${dots}</div>
    </div>
    <div class="keypad">
      ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-act="pin-key" data-k="${n}">${n}</button>`).join('')}
      <button class="plain" data-act="bio" aria-label="Usar biometria">${ico('finger')}</button>
      <button data-act="pin-key" data-k="0">0</button>
      <button class="plain" data-act="pin-del" aria-label="Apagar">${ico('back')}</button>
    </div>
    <p class="hint center" style="margin-top:6px">${DB.settings.pin ? 'Digite o PIN que você definiu · biometria simulada' : 'Nenhum PIN definido ainda — abra Ajustes → Segurança do cofre'}</p>`;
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
  const content = `
    <div class="alert ok">${ico('lockOpen')}<div><strong>Cofre desbloqueado</strong><span>${DB.creds.length} credenciais guardadas neste dispositivo.</span></div></div>
    <div class="searchbar">
      ${ico('search')}
      <input id="searchInput" data-key="senhas" placeholder="Buscar serviço, usuário ou cliente" value="${esc(S.q.senhas || '')}" autocomplete="off">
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
        <div class="cf-main"><span>Senha</span><strong class="mono">${visible ? esc(p.password) : '••••••••••'}</strong></div>
        <button class="iconbtn sm" data-act="toggle-show" data-id="${p.id}" aria-label="Mostrar senha">${ico(visible ? 'eyeoff' : 'eye')}</button>
        <button class="iconbtn sm" data-act="copy-pass" data-id="${p.id}" aria-label="Copiar senha">${ico('copy')}</button>
      </div>
      <div class="cred-field">
        <div class="cf-main"><span>URL</span><strong>${esc(p.url || '—')}</strong></div>
        ${p.url ? `<a class="iconbtn sm" href="${esc(p.url)}" target="_blank" rel="noopener" aria-label="Abrir site">${ico('external')}</a>` : ''}
      </div>
      ${p.notes ? `<div class="cred-field"><div class="cf-main"><span>Observações</span><strong style="font-weight:500;font-size:13px">${esc(p.notes)}</strong></div></div>` : ''}
    </div>
    <div class="stack">
      <button class="btn btn-primary" data-act="edit-cred" data-id="${p.id}">${ico('edit')} Editar credencial</button>
      <button class="btn btn-danger-ghost" data-act="del-cred" data-id="${p.id}">${ico('trash')} Excluir</button>
    </div>
    <p class="hint center">Senhas ficam salvas apenas neste dispositivo.</p>`;
  return shell({ title: 'Detalhes da senha', subtitle: p.service, back: true }, content);
}

function credFormView(id) {
  const p = id ? get.cred(id) : null;
  const content = `
    <form class="form" data-form="cred" data-id="${p ? p.id : ''}">
      <label class="field"><span>Cliente</span><select class="input" name="clientId" required>${clientOptions(p ? p.clientId : '', false)}</select></label>
      ${field('Serviço / sistema', 'service', p ? p.service : '', 'required placeholder="Ex.: E-mail, roteador, prontuário"')}
      ${field('Usuário', 'username', p ? p.username : '', 'placeholder="usuario@email.com"')}
      <div class="field">
        <span>Senha</span>
        <div style="display:flex;gap:7px">
          <input class="input" id="passField" name="password" value="${esc(p ? p.password : '')}" placeholder="••••••••" required>
          <button class="iconbtn" type="button" data-act="gen-pass" aria-label="Gerar senha forte" style="height:46px;width:46px">${ico('key')}</button>
        </div>
      </div>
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
  const rnd = n => {
    const a = new Uint32Array(1);
    crypto.getRandomValues(a);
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
