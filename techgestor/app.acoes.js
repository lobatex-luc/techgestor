/* ---------------------- renderização ---------------------- */
function view(sc) {
  switch (sc.name) {
    case 'onboarding': return onboardingView();
    case 'inicio': return dashboardView();
    case 'clientes': return clientsView();
    case 'cliente': return clientView(sc.id);
    case 'clienteForm': return clientFormView(sc.id);
    case 'horasForm': return hoursFormView(sc.clientId, sc.entryId, sc.copyId);
    case 'estoque': return stockView();
    case 'item': return itemView(sc.id);
    case 'itemForm': return itemFormView(sc.id);
    case 'mov': return moveFormView(sc.id, sc.type);
    case 'senhas': return vaultView();
    case 'senha': return credView(sc.id);
    case 'senhaForm': return credFormView(sc.id);
    case 'faturas': return invoicesView();
    case 'preview': return invoicePreviewView(sc.clientId, sc.month);
    case 'fatura': return invoiceView(sc.id);
    case 'enviada': return sentView(sc.invoiceId);
    case 'config': return configView();
    default: return dashboardView();
  }
}

function currentScreen() {
  if (!DB.onboarded) return { name: 'onboarding' };
  return S.stack[S.stack.length - 1];
}

let captureMode = null;
let captureRequest = 0;
let secureReady = false;

window.techGestorScreenProtected = request => {
  if (request !== captureRequest || !captureMode) return;
  secureReady = true;
  render();
};

function render() {
  document.documentElement.dataset.theme = DB.settings.theme === 'dark' ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', DB.settings.theme === 'dark' ? '#0b1220' : '#f4f6fb');
  const sc = currentScreen();
  const privacy = window.AndroidPrivacy;
  const sensitive = ['senhas', 'senha', 'senhaForm', 'config', 'onboarding'].includes(sc.name);
  const changed = privacy && sensitive !== captureMode;
  if (changed) {
    captureMode = sensitive;
    captureRequest++;
    secureReady = false;
    if (sensitive) privacy.setProtected(true, captureRequest);
  }
  if (privacy && sensitive && !secureReady) return;
  const key = JSON.stringify(sc);
  S.listRender = null;
  appEl.innerHTML = view(sc);
  if (changed && !sensitive) privacy.setProtected(false, captureRequest);
  if (key !== S.lastScreen) {
    S.lastScreen = key;
    window.scrollTo(0, 0);
    const title = appEl.querySelector('.topbar h1');
    if (title) {
      title.setAttribute('tabindex', '-1');
      try { title.focus({ preventScroll: true }); } catch (e) { title.focus(); }
    }
  }
}

function go(tab) {
  S.tab = tab;
  S.stack = [{ name: tab }];
  render();
}
function push(sc) {
  S.stack.push(sc);
  render();
}
function backTo(tab) {
  S.tab = tab;
  S.stack = [{ name: tab }];
  render();
}

/* Usado pelo botão Voltar do Android (MainActivity): devolve true quando a
   tela mudou, para o app não fechar no meio de um formulário. */
window.techgestorBack = function () {
  if (S.stack.length > 1) {
    S.stack.pop();
    render();
    return true;
  }
  if (S.tab !== 'inicio') {
    go('inicio');
    return true;
  }
  return false;
};

/* ---------------------- cronômetro ---------------------- */
function startTimer(clientId) {
  const input = document.getElementById('timerDesc');
  const chamadoEl = document.getElementById('timerChamado');
  const desc = (input && input.value.trim()) || 'Serviço técnico';
  const chamado = chamadoEl ? chamadoEl.value.trim() : (S.timer ? S.timer.chamado || '' : '');
  if (S.timer && S.timer.clientId !== clientId) {
    S.timer = null;
    toast('O cronômetro anterior foi descartado.');
  }
  const acc = S.timer && S.timer.clientId === clientId ? S.timer.acc : 0;
  const now = Date.now();
  const firstStart = S.timer ? S.timer.firstStart : now;
  S.timer = { clientId, desc, chamado, acc, firstStart, startedAt: now, running: true };
  saveTimer();
  render();
}
function pauseTimer() {
  if (!S.timer || !S.timer.running) return;
  S.timer.acc = timerElapsed();
  S.timer.pausedAt = Date.now();
  S.timer.running = false;
  saveTimer();
  render();
}
function stopTimer(clientId) {
  if (!S.timer || S.timer.clientId !== clientId) return;
  const elapsed = timerElapsed();
  const minutes = Math.round(elapsed / 600) / 100;
  const hours = minutes / 60;
  if (elapsed < 18000) {
    toast('O tempo ainda é muito curto para lançar.');
    return;
  }
  const start = S.timer.firstStart || (S.timer.running && !S.timer.acc ? S.timer.startedAt : 0);
  const end = S.timer.running ? Date.now() : S.timer.pausedAt;
  const clock = ms => pad(new Date(ms).getHours()) + ':' + pad(new Date(ms).getMinutes());
  const entry = {
    id: uid('entry'),
    clientId,
    date: todayISO(new Date(start || end || Date.now())),
    arrival: start && end ? clock(start) : '',
    departure: start && end ? clock(end) : '',
    workedMinutes: minutes,
    billedMinutes: minutes,
    hours,
    rate: rateOf(clientId),
    description: str(S.timer.desc).trim() || 'Serviço técnico',
    chamado: str(S.timer.chamado).trim(),
    source: 'timer'
  };
  if (!saveDB({ ...DB, entries: [...DB.entries, entry] })) return;
  S.timer = null;
  saveTimer();
  S.month = entry.date.slice(0, 7);
  render();
  const c = get.client(clientId);
  toast(`${hnum(hours)} h lançadas${c ? ' para ' + c.name : ''}.`);
}

/* ---------------------- cofre ---------------------- */
async function tryUnlock(pin) {
  const wait = lockWaitMs();
  if (wait > 0) {
    S.pin = '';
    render();
    toast(`Aguarde ${Math.ceil(wait / 1000)} s antes de tentar de novo.`);
    return;
  }
  let ok = false;
  try {
    ok = await unlockVault(pin);
  } catch (e) {
    ok = false;
  }
  if (ok) {
    clearVaultFails();
    S.lastActivity = Date.now();
    S.vault = true;
    render();
    toast('Cofre desbloqueado. Ele se bloqueia sozinho em 3 minutos sem uso.');
  } else {
    S.vault = false;
    S.key = null;
    S.secrets = {};
    registerVaultFail();
    const blocked = lockWaitMs();
    const left = Math.max(0, VAULT_MAX_TRIES - Number(DB.settings.pinFails || 0));
    render();
    toast(blocked > 0
      ? `PIN incorreto. Teclado bloqueado por ${Math.ceil(blocked / 1000)} s.`
      : `PIN incorreto. ${left} tentativa(s) antes do bloqueio.`);
  }
}

/* ---------------------- backup ---------------------- */
function exportData() {
  let json;
  try {
    json = JSON.stringify({
      app: 'TechGestor',
      version: APP_VERSION,
      exportedAt: new Date().toISOString(),
      data: DB
    }, null, 2);
  } catch (e) {
    toast('Não foi possível gerar o backup.');
    return;
  }
  const name = 'techgestor-backup-' + todayISO() + '.json';
  const bridge = window.AndroidShare;
  if (bridge && typeof bridge.shareFile === 'function') {
    try {
      const res = bridge.shareFile(bytesToB64(new TextEncoder().encode(json)), name, 'application/json', 'Backup do TechGestor', 'Backup dos dados do TechGestor.');
      if (res === 'ok') {
        toast('Escolha onde salvar o backup.');
        return;
      }
    } catch (e) {}
  }
  try {
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 6000);
    toast('Backup gerado. Guarde o arquivo em local seguro.');
  } catch (e) {
    toast('Não foi possível gerar o backup.');
  }
}

/* Valida o envelope do arquivo e devolve o objeto de dados. Usado tanto pela
   importação de arquivo quanto pela restauração de uma cópia do aparelho. */
function readBackupObject(parsed) {
  if (!parsed || typeof parsed !== 'object') throw new Error('formato');
  if (parsed.app && parsed.app !== 'TechGestor') throw new Error('outro app');
  const raw = parsed.data ? parsed.data : parsed;
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.clients)
      || !raw.settings || typeof raw.settings !== 'object' || Array.isArray(raw.settings)) {
    throw new Error('formato');
  }
  return raw;
}

function applyBackup(raw) {
  const next = normalize(raw);
  let previousUndo;
  try {
    previousUndo = localStorage.getItem(PREIMPORT_KEY);
    localStorage.setItem(PREIMPORT_KEY, JSON.stringify(DB));
  } catch (e) {
    toast('Não foi possível guardar os dados atuais para desfazer a importação. Libere espaço e tente novamente.');
    return;
  }
  if (!saveDB(next)) {
    try {
      if (previousUndo == null) localStorage.removeItem(PREIMPORT_KEY);
      else localStorage.setItem(PREIMPORT_KEY, previousUndo);
    } catch (e) {}
    return;
  }
  resetBackupSession();
  backTo('inicio');
  toast('Backup restaurado. Desbloqueie o cofre com o PIN do backup.');
}

function resetBackupSession() {
  lockVault();
  S.timer = null;
  saveTimer();
  S.backups = null;
  S.q = {};
  S.month = curMonth();
}

async function importData(file) {
  if (!file) return;
  let raw;
  try {
    const text = await file.text();
    raw = readBackupObject(JSON.parse(text));
  } catch (e) {
    toast('Arquivo inválido. Use um backup gerado pelo TechGestor.');
    return;
  }
  if (!confirm('Substituir os dados deste aparelho pelo backup? O que está aqui será apagado (dá para desfazer em Ajustes → Backup).')) return;
  applyBackup(raw);
}

/* ---------------------- ações ---------------------- */
document.addEventListener('click', ev => {
  const btn = ev.target.closest('[data-act]');
  if (!btn) return;
  const act = btn.dataset.act;
  const id = btn.dataset.id || '';

  switch (act) {
    case 'tab':
      go(btn.dataset.tab);
      break;
    case 'back':
      if (S.stack.length > 1) S.stack.pop(); else go(S.tab);
      render();
      break;
    case 'theme':
      DB.settings.theme = DB.settings.theme === 'dark' ? 'light' : 'dark';
      persist();
      render();
      break;
    case 'set-theme':
      DB.settings.theme = btn.dataset.v;
      persist();
      render();
      break;
    case 'month':
      S.month = addMonths(S.month, Number(btn.dataset.delta));
      render();
      break;
    case 'config':
      push({ name: 'config' });
      break;
    case 'open-client':
      push({ name: 'cliente', id });
      break;
    case 'new-client':
      push({ name: 'clienteForm', id: '' });
      break;
    case 'edit-client':
      push({ name: 'clienteForm', id });
      break;
    case 'del-client': {
      const c = get.client(id);
      if (!c || !confirm(`Excluir "${c.name}" e todos os registros ligados a ele?`)) break;
      const saved = saveDB({
        ...DB,
        clients: DB.clients.filter(x => x.id !== id),
        entries: DB.entries.filter(x => x.clientId !== id),
        creds: DB.creds.filter(x => x.clientId !== id),
        invoices: DB.invoices.filter(x => x.clientId !== id),
        moves: DB.moves.map(m => m.clientId === id ? { ...m, clientId: null } : m)
      });
      if (!saved) break;
      if (S.timer && S.timer.clientId === id) { S.timer = null; saveTimer(); }
      backTo('clientes');
      toast('Cliente excluído.');
      break;
    }
    case 'new-hours':
      push({ name: 'horasForm', clientId: id });
      break;
    case 'return-entry': {
      const original = DB.entries.find(x => x.id === id);
      if (original) push({ name: 'horasForm', clientId: original.clientId, copyId: original.id });
      break;
    }
    case 'edit-entry': {
      const e = DB.entries.find(x => x.id === id);
      if (!e) break;
      push({ name: 'horasForm', clientId: e.clientId, entryId: e.id });
      break;
    }
    case 'del-entry': {
      const e = DB.entries.find(x => x.id === id);
      if (!e || !confirm('Excluir este lançamento de horas?')) break;
      DB.entries = DB.entries.filter(x => x.id !== id);
      persist();
      render();
      toast('Lançamento excluído.');
      break;
    }
    case 'timer-start':
      startTimer(id);
      break;
    case 'timer-pause':
      pauseTimer();
      break;
    case 'timer-stop':
      stopTimer(id);
      break;
    case 'new-item':
      push({ name: 'itemForm', id: '' });
      break;
    case 'open-item':
      push({ name: 'item', id });
      break;
    case 'edit-item':
      push({ name: 'itemForm', id });
      break;
    case 'del-item': {
      const it = get.item(id);
      if (!it || !confirm(`Excluir "${it.name}" do estoque?`)) break;
      const saved = saveDB({
        ...DB,
        items: DB.items.filter(x => x.id !== id),
        moves: DB.moves.map(m => m.itemId === id
          ? { ...m, itemName: moveName(m), salePrice: movePrice(m) }
          : m)
      });
      if (!saved) break;
      backTo('estoque');
      toast('Item excluído.');
      break;
    }
    case 'move':
      push({ name: 'mov', id, type: btn.dataset.type });
      break;
    case 'pin-key': {
      if (!vaultConfigured()) {
        toast('Defina um PIN em Ajustes → Segurança do cofre.');
        break;
      }
      if (lockWaitMs() > 0) {
        toast('Teclado bloqueado. Aguarde alguns segundos.');
        break;
      }
      if (S.pin.length >= 4) break;
      S.pin += btn.dataset.k;
      if (S.pin.length === 4) {
        const pin = S.pin;
        S.pin = '';
        tryUnlock(pin);
      } else {
        render();
      }
      break;
    }
    case 'pin-del':
      S.pin = S.pin.slice(0, -1);
      render();
      break;
    case 'lock':
      lockVault();
      render();
      break;
    case 'new-cred':
      push({ name: 'senhaForm', id: '' });
      break;
    case 'open-cred':
      push({ name: 'senha', id });
      break;
    case 'edit-cred':
      push({ name: 'senhaForm', id });
      break;
    case 'del-cred': {
      const p = get.cred(id);
      if (!p || !confirm(`Excluir a credencial "${p.service}"?`)) break;
      DB.creds = DB.creds.filter(x => x.id !== id);
      delete S.secrets[id];
      persist();
      backTo('senhas');
      toast('Credencial excluída.');
      break;
    }
    case 'toggle-show':
      if (S.shown.has(id)) S.shown.delete(id); else S.shown.add(id);
      render();
      break;
    case 'copy-pass': {
      const p = get.cred(id);
      if (p) copyText(secretOf(p), 'Senha');
      break;
    }
    case 'copy-text':
      copyText(btn.dataset.val || '', 'Valor');
      break;
    case 'gen-pass': {
      const f = document.getElementById('passField');
      const lenEl = document.getElementById('passLen');
      if (f) {
        f.value = genPassword(Number(lenEl ? lenEl.value : 16));
        f.focus();
        toast('Senha forte gerada.');
      }
      break;
    }
    case 'filter-cred':
      S.q.credClient = id;
      render();
      break;
    case 'preview':
      push({ name: 'preview', clientId: id, month: S.month });
      break;
    case 'view-invoice':
      push({ name: 'fatura', id });
      break;
    case 'save-invoice': {
      const numberEl = document.getElementById('invoiceNumber');
      const number = numberEl && numberEl.value.trim();
      const inv = saveInvoiceChanges(draft => buildInvoice(draft, id, btn.dataset.month, { number }));
      if (!inv) break;
      render();
      toast(`Comprovante ${inv.number} salvo como pendente.`);
      break;
    }
    case 'send-invoice': {
      const numberEl = document.getElementById('invoiceNumber');
      const number = numberEl && numberEl.value.trim();
      const c = get.client(id);
      const mk = btn.dataset.month;
      if (!c) break;
      const stored = DB.invoices.find(i => i.clientId === id && i.month === mk && i.status === 'pago');
      if ((stored ? stored.total : totalFor(id, mk)) <= 0) {
        toast('Não há horas ou peças neste mês para enviar.');
        break;
      }
      const inv = stored || saveInvoiceChanges(draft => buildInvoice(draft, id, mk, { number }));
      if (!inv) break;
      openMail(inv, false);
      push({ name: 'enviada', invoiceId: inv.id });
      break;
    }
    case 'mark-sent': {
      const inv = get.invoice(id);
      if (!inv || inv.status !== 'pendente') break;
      const sent = { ...inv, status: 'enviado', sentAt: new Date().toISOString() };
      if (!saveDB({ ...DB, invoices: DB.invoices.map(i => i === inv ? sent : i) })) break;
      backTo('faturas');
      toast('Comprovante marcado como enviado.');
      break;
    }
    case 'open-mail': {
      const inv = get.invoice(id);
      if (inv) {
        openMail(inv, false);
        if (inv.status === 'pendente') push({ name: 'enviada', invoiceId: inv.id });
      }
      break;
    }
    case 'copy-receipt': {
      const inv = get.invoice(id);
      if (inv) copyText(receiptText(inv), 'Comprovante');
      break;
    }
    case 'pay-invoice': {
      const inv = get.invoice(id);
      if (!inv || inv.status === 'pago') break;
      const paid = saveInvoiceChanges(draft => {
        let doc = draft.invoices.find(i => i.id === id);
        if (doc.status === 'pendente' && currentScreen().name === 'preview') {
          const number = document.getElementById('invoiceNumber').value.trim();
          doc = buildInvoice(draft, doc.clientId, doc.month, { number });
        }
        const c = get.client(doc.clientId);
        doc.status = 'pago';
        if (!doc.client && c) doc.client = invoiceClientDetails(c);
        if (!doc.tech) doc.tech = { ...DB.settings.tech };
        if (!doc.pay) doc.pay = { ...DB.settings.pay };
        return doc;
      });
      if (!paid) break;
      render();
      toast('Comprovante marcado como pago. Ele não será mais alterado.');
      break;
    }
    case 'del-invoice': {
      const inv = get.invoice(id);
      if (!inv || !confirm('Excluir este comprovante do histórico?')) break;
      DB.invoices = DB.invoices.filter(x => x.id !== id);
      persist();
      backTo('faturas');
      toast('Comprovante excluído.');
      break;
    }
    case 'gen-batch': {
      const target = prevMonth(curMonth());
      const pend = missingInvoices(target);
      if (!pend.length) {
        toast(`Nenhum comprovante a gerar em ${monthLabel(target)}.`);
        break;
      }
      if (!confirm(`Gerar ${pend.length} comprovante(s) de ${monthLabel(target)}?`)) break;
      const saved = saveInvoiceChanges(draft => pend.map(c => buildInvoice(draft, c.id, target)));
      if (!saved) break;
      S.month = target;
      go('faturas');
      toast(`${pend.length} comprovante(s) de ${monthLabel(target)} gerado(s). Abra cada um para enviar.`);
      break;
    }
    case 'toggle-auto':
      DB.settings.autoSend = !DB.settings.autoSend;
      persist();
      render();
      toast(DB.settings.autoSend ? 'Lembrete de envio ativado.' : 'Lembrete de envio desativado.');
      break;
    case 'export-data':
      exportData();
      break;
    case 'toggle-autobackup':
      DB.settings.autoBackup = DB.settings.autoBackup === false;
      persist();
      render();
      toast(DB.settings.autoBackup
        ? 'Backup automático ativado. As cópias ficam na memória do celular.'
        : 'Backup automático desativado.');
      break;
    case 'backup-now': {
      const res = runAutoBackup(true);
      if (res && res.ok) {
        render();
        toast('Cópia salva em ' + (res.dir || backupFolder()) + '.');
      } else if (res && res.error === 'sem-dados') {
        toast('Ainda não há dados para copiar.');
      } else {
        toast('Não foi possível salvar a cópia neste aparelho.');
      }
      break;
    }
    case 'restore-backup':
      restoreAutoBackup(id);
      break;
    case 'del-backup':
      if (!confirm('Excluir esta cópia do aparelho? Ela não poderá ser restaurada depois.')) break;
      if (removeAutoBackup(id)) {
        render();
        toast('Cópia excluída.');
      } else {
        toast('Não foi possível excluir a cópia.');
      }
      break;
    case 'undo-import': {
      let raw = '';
      try { raw = localStorage.getItem(PREIMPORT_KEY) || ''; } catch (e) {}
      if (!raw) {
        toast('Nada para desfazer.');
        break;
      }
      if (!confirm('Voltar aos dados de antes da última importação?')) break;
      let next;
      try {
        next = normalize(JSON.parse(raw));
      } catch (e) {
        toast('A cópia anterior está corrompida.');
        break;
      }
      if (!saveDB(next)) break;
      try { localStorage.removeItem(PREIMPORT_KEY); } catch (e) {}
      resetBackupSession();
      render();
      toast('Dados anteriores restaurados.');
      break;
    }
    case 'wipe-data':
      if (!confirm('Apagar TODOS os dados deste aplicativo? Não há como recuperar.')) break;
      if (!confirm('Tem certeza? Clientes, horas, estoque, senhas e comprovantes serão apagados.')) break;
      const copies = backupBridge() ? backupList().slice() : [];
      copies.forEach(b => { try { removeAutoBackup(b.name); } catch (e) {} });
      try { localStorage.removeItem(PREIMPORT_KEY); } catch (e) {}
      S.backups = null;
      DB = emptyDB();
      persist();
      S.timer = null;
      saveTimer();
      lockVault();
      S.q = {};
      S.month = curMonth();
      S.stack = [{ name: 'inicio' }];
      S.tab = 'inicio';
      render();
      toast('Dados apagados. Configure o app novamente.');
      break;
    default:
      break;
  }
});

document.addEventListener('change', ev => {
  const el = ev.target;
  if (!el || !el.dataset) return;
  if (el.dataset.act === 'send-day') {
    DB.settings.sendDay = Number(el.value);
    persist();
    render();
    toast(`Lembrete configurado para o dia ${DB.settings.sendDay}.`);
  }
  if (el.dataset.act === 'filter-inv') {
    S.q.invClient = el.value;
    render();
  }
  if (el.id === 'importFile') {
    const file = el.files && el.files[0];
    el.value = '';
    importData(file);
  }
});

document.addEventListener('input', ev => {
  const el = ev.target;
  if (el.form && el.form.dataset.form === 'horas') {
    const fields = el.form.elements;
    const worked = fields.workedMinutes;
    const billed = fields.billedMinutes;
    if (el === billed) el.form.dataset.manualBill = billed.value === '' ? '' : '1';
    if ((el === fields.arrival || el === fields.departure) && fields.arrival.value && fields.departure.value) {
      const minuteOfDay = value => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
      const difference = minuteOfDay(fields.departure.value) - minuteOfDay(fields.arrival.value);
      worked.value = difference < 0 ? difference + 1440 : difference;
    }
    if (el !== billed && [fields.arrival, fields.departure, worked].includes(el) && !el.form.dataset.manualBill) {
      billed.value = worked.value;
    }
  }
  if (S.timer && (el.id === 'timerDesc' || el.id === 'timerChamado')) {
    const screen = currentScreen();
    if (screen.name === 'cliente' && screen.id === S.timer.clientId) {
      const key = el.id === 'timerDesc' ? 'desc' : 'chamado';
      S.timer[key] = el.value;
      saveTimer();
    }
  }
  if (el && el.id === 'searchInput') {
    S.q[el.dataset.key || 'default'] = el.value;
    const host = document.getElementById('listHost');
    if (host && typeof S.listRender === 'function') host.innerHTML = S.listRender();
  }
});

document.addEventListener('submit', async ev => {
  const form = ev.target.closest('form[data-form]');
  if (!form) return;
  ev.preventDefault();
  const data = Object.fromEntries(new FormData(form).entries());
  const kind = form.dataset.form;
  const id = form.dataset.id || '';
  const text = v => String(v == null ? '' : v).trim();

  if (kind === 'onboarding') {
    const name = text(data.name);
    const email = text(data.email);
    const pin = text(data.pin);
    if (!name) return toast('Informe seu nome ou empresa.');
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return toast('Informe um e-mail válido para os comprovantes.');
    if (!/^\d{4}$/.test(pin)) return toast('O PIN precisa ter 4 dígitos.');
    if (pin !== text(data.pin2)) return toast('Os PINs não conferem.');
    DB.settings.tech = {
      name,
      doc: text(data.doc),
      email,
      phone: text(data.phone),
      rate: num(data.rate)
    };
    DB.onboarded = true;
    if (cryptoAvailable()) {
      try {
        const made = await createVault(pin);
        DB.settings.vault = made.meta;
        DB.settings.pin = '';
        S.key = made.key;
        S.secrets = {};
      } catch (e) {
        DB.settings.pin = pin;
      }
    } else {
      DB.settings.pin = pin;
    }
    persist();
    S.stack = [{ name: 'inicio' }];
    S.tab = 'inicio';
    render();
    toast('Tudo pronto! Cadastre seu primeiro cliente.');
    return;
  }

  if (!DB.onboarded) return;

  if (kind === 'cliente') {
    const name = text(data.name);
    if (!name) return toast('Informe o nome do cliente.');
    const payload = {
      name,
      email: text(data.email),
      phone: text(data.phone),
      doc: text(data.doc),
      address: text(data.address),
      rate: num(data.rate),
      notes: text(data.notes)
    };
    if (id) {
      const c = get.client(id);
      if (c) Object.assign(c, payload);
    } else {
      DB.clients.push(Object.assign({ id: uid('cl') }, payload));
    }
    persist();
    S.stack.pop();
    render();
    toast('Cliente salvo.');
    return;
  }

  if (kind === 'horas') {
    const worked = num(data.workedMinutes);
    const billed = num(data.billedMinutes);
    if (!get.client(id) || worked <= 0 || billed <= 0) return toast('Informe os minutos trabalhados e cobrados.');
    if (!!data.arrival !== !!data.departure) return toast('Preencha os dois horários ou deixe ambos em branco.');
    const entryId = form.dataset.entry;
    const clientEntry = key => DB.entries.find(e => e.id === key && e.clientId === id);
    const current = entryId ? clientEntry(entryId) : null;
    const copyId = currentScreen().copyId;
    const original = copyId ? clientEntry(copyId) : null;
    if ((entryId && !current) || (copyId && !original)) return toast('Atendimento não encontrado.');
    const entry = {
      ...(current || { id: uid('entry'), clientId: id, rate: rateOf(id), source: 'manual' }),
      returnOf: original ? original.returnOf || original.id : (current && current.returnOf) || '',
      returnDate: original ? original.returnDate || original.date : (current && current.returnDate) || '',
      date: text(data.date) || todayISO(),
      arrival: text(data.arrival),
      departure: text(data.departure),
      workedMinutes: worked,
      billedMinutes: billed,
      hours: billed / 60,
      description: text(data.description) || 'Serviço técnico',
      chamado: text(data.chamado)
    };
    const entries = current ? DB.entries.map(e => e === current ? entry : e) : [...DB.entries, entry];
    if (!saveDB({ ...DB, entries })) return;
    S.month = entry.date.slice(0, 7);
    S.stack.pop();
    render();
    toast(current ? 'Alterações salvas.' : 'Atendimento registrado.');
    return;
  }

  if (kind === 'item') {
    const name = text(data.name);
    if (!name) return toast('Informe o nome do item.');
    const payload = {
      name,
      category: text(data.category) || 'Geral',
      costPrice: num(data.costPrice),
      salePrice: num(data.salePrice),
      minQty: Math.max(0, Math.round(num(data.minQty)))
    };
    if (id) {
      const it = get.item(id);
      if (it) Object.assign(it, payload);
    } else {
      payload.qty = Math.max(0, Math.round(num(data.qty)));
      DB.items.push(Object.assign({ id: uid('it') }, payload));
    }
    persist();
    S.stack.pop();
    render();
    toast('Item salvo.');
    return;
  }

  if (kind === 'mov') {
    const it = get.item(id);
    const type = form.dataset.type === 'out' ? 'out' : 'in';
    const qty = Math.round(num(data.qty));
    if (!it || qty <= 0) return toast('Informe uma quantidade válida.');
    if (type === 'out' && qty > it.qty) return toast(`Só há ${it.qty} un em estoque.`);
    it.qty += type === 'in' ? qty : -qty;
    DB.moves.push({
      id: uid('mv'),
      itemId: it.id,
      type,
      qty,
      clientId: type === 'out' ? (text(data.clientId) || null) : null,
      date: text(data.date) || todayISO(),
      note: text(data.note),
      itemName: it.name,
      salePrice: num(it.salePrice)
    });
    persist();
    S.stack.pop();
    render();
    toast(`${type === 'out' ? 'Saída' : 'Entrada'} de ${qty} un registrada.`);
    return;
  }

  if (kind === 'cred') {
    const service = text(data.service);
    if (!service) return toast('Informe o serviço.');
    if (!DB.clients.length) return toast('Cadastre um cliente antes de guardar senhas.');
    const plain = text(data.password);
    const payload = {
      clientId: text(data.clientId) || (DB.clients[0] ? DB.clients[0].id : ''),
      service,
      username: text(data.username),
      url: text(data.url),
      notes: text(data.notes)
    };
    try {
      if (id) {
        const p = get.cred(id);
        if (p) {
          Object.assign(p, payload);
          await storePassword(p, plain);
        }
      } else {
        const cred = Object.assign({ id: uid('cr'), password: '', enc: null }, payload);
        await storePassword(cred, plain);
        DB.creds.push(cred);
      }
    } catch (e) {
      toast('Não foi possível proteger a senha neste aparelho.');
      return;
    }
    persist();
    S.stack.pop();
    render();
    toast('Credencial salva no cofre.');
    return;
  }

  if (kind === 'tech') {
    const name = text(data.name);
    if (!name) return toast('Informe seu nome ou empresa.');
    DB.settings.tech = {
      name,
      doc: text(data.doc),
      email: text(data.email),
      phone: text(data.phone),
      rate: num(data.rate)
    };
    persist();
    render();
    toast('Seus dados foram atualizados.');
    return;
  }

  if (kind === 'pay') {
    DB.settings.pay = { pix: text(data.pix), bank: text(data.bank) };
    persist();
    render();
    toast('Dados de pagamento salvos.');
    return;
  }

  if (kind === 'pin') {
    const pin = text(data.pin);
    if (!/^\d{4}$/.test(pin)) return toast('O PIN precisa ter 4 dígitos.');
    if (pin !== text(data.pin2)) return toast('Os PINs não conferem.');
    if (!S.vault) return toast('Desbloqueie o cofre na aba Senhas antes de trocar o PIN.');
    if (!cryptoAvailable()) {
      DB.settings.pin = pin;
      persist();
      render();
      toast('PIN atualizado (sem criptografia neste aparelho).');
      return;
    }
    try {
      await setVaultPin(pin);
    } catch (e) {
      toast('Não foi possível atualizar o PIN.');
      return;
    }
    persist();
    render();
    toast('PIN atualizado e senhas recifradas.');
  }
});

/* ---------------------- bloqueio automático do cofre ---------------------- */
/* Sem uso por 3 minutos, ou ao sair do app, a chave sai da memória. */
const VAULT_IDLE_MS = 3 * 60 * 1000;
function noteActivity() {
  S.lastActivity = Date.now();
}
['pointerdown', 'keydown', 'input', 'change', 'focusin'].forEach(name => {
  document.addEventListener(name, noteActivity, true);
});
function autoLockVault(message) {
  if (!S.vault) return;
  lockVault();
  if (S.tab === 'senhas') {
    S.stack = [{ name: 'senhas' }];
    render();
  }
  toast(message);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) autoLockVault('Cofre bloqueado ao sair do app.');
  else S.lastActivity = Date.now();
});
setInterval(() => {
  if (S.vault && Date.now() - (S.lastActivity || Date.now()) > VAULT_IDLE_MS) {
    autoLockVault('Cofre bloqueado por inatividade.');
  }
}, 15000);

/* relógio do cronômetro */
setInterval(() => {
  const el = document.getElementById('timerClock');
  if (el && S.timer && currentScreen().id === S.timer.clientId) {
    el.textContent = fmtClock(timerElapsed());
  }
}, 500);

render();
