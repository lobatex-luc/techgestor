/* ---------------------- renderização ---------------------- */
function view(sc) {
  switch (sc.name) {
    case 'onboarding': return onboardingView();
    case 'inicio': return dashboardView();
    case 'clientes': return clientsView();
    case 'cliente': return clientView(sc.id);
    case 'clienteForm': return clientFormView(sc.id);
    case 'horasForm': return hoursFormView(sc.clientId, sc.entryId, sc.copyId, sc.callId);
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
    case 'pagamento': return paymentFormView(sc.invoiceId);
    case 'estorno': return refundFormView(sc.invoiceId);
    case 'chamados': return callsView();
    case 'chamado': return callView(sc.id);
    case 'chamadoForm': return callFormView(sc.id);
    case 'orcamento': return budgetFormView(sc.callId);
    case 'chamadoPeca': return callPartFormView(sc.callId);
    case 'relatorios': return reportsView();
    case 'backupSenha': return backupPasswordView();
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

function resolvedTheme() {
  const t = DB.settings.theme;
  if (t === 'auto') return (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
  return t === 'dark' ? 'dark' : 'light';
}
function render() {
  const rt = resolvedTheme();
  document.documentElement.dataset.theme = rt;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', rt === 'dark' ? '#0b1220' : '#f4f6fb');
  if (LOAD_ERROR) {
    appEl.innerHTML = recoveryView();
    return;
  }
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
  const c0 = get.client(clientId);
  if (c0 && c0.archived) {
    toast('Cliente arquivado. Reative-o para usar o cronômetro.');
    return;
  }
  const input = document.getElementById('timerDesc');
  const chamadoEl = document.getElementById('timerChamado');
  const desc = (input && input.value.trim()) || 'Serviço técnico';
  const chamado = chamadoEl ? chamadoEl.value.trim() : (S.timer ? S.timer.chamado || '' : '');
  if (S.timer && S.timer.clientId !== clientId && (S.timer.running || S.timer.acc > 0)) {
    toast('Finalize (ou cancele) o cronômetro atual antes de iniciar outro.');
    const other = get.client(S.timer.clientId);
    if (other) S.stack = [{ name: 'clientes' }, { name: 'cliente', id: other.id }];
    render();
    return;
  }
  const acc = S.timer && S.timer.clientId === clientId ? S.timer.acc : 0;
  const now = Date.now();
  const firstStart = S.timer ? S.timer.firstStart : now;
  S.timer = { clientId, desc, chamado, acc, firstStart, startedAt: now, startedMono: monoNow(), running: true };
  saveTimer();
  render();
}
function pauseTimer() {
  if (!S.timer || !S.timer.running) return;
  S.timer.acc = timerElapsed();
  S.timer.pausedAt = Date.now();
  S.timer.startedMono = 0;
  S.timer.running = false;
  saveTimer();
  render();
}
function cancelTimer() {
  if (!S.timer) return;
  if (!confirm('Descartar o tempo registrado neste cronômetro? Ele não será lançado.')) return;
  S.timer = null;
  saveTimer();
  render();
  toast('Cronômetro cancelado.');
}
function stopTimer(clientId) {
  if (!S.timer || S.timer.clientId !== clientId) return;
  const elapsed = timerElapsed();
  const worked = Math.max(1, Math.round(elapsed / 60000));
  if (elapsed < 18000) {
    toast('O tempo ainda é muito curto para lançar.');
    return;
  }
  const start = S.timer.firstStart || (S.timer.running && !S.timer.acc ? S.timer.startedAt : 0);
  const end = S.timer.running ? Date.now() : S.timer.pausedAt;
  const clock = ms => pad(new Date(ms).getHours()) + ':' + pad(new Date(ms).getMinutes());
  const startDate = new Date(start || end || Date.now());
  const endDate = new Date(end || start || Date.now());
  const billed = Math.max(worked, minMinutesFor(clientId));
  const hours = billed / 60;
  const entry = {
    id: uid('entry'),
    clientId,
    date: todayISO(startDate),
    arrival: start && end ? clock(start) : '',
    departure: start && end ? clock(end) : '',
    workedMinutes: worked,
    billedMinutes: billed,
    hours,
    rate: rateOf(clientId),
    description: str(S.timer.desc).trim() || 'Serviço técnico',
    chamado: str(S.timer.chamado).trim(),
    source: 'timer',
    nextDay: todayISO(startDate) !== todayISO(endDate),
    freeReason: '',
    billNote: ''
  };
  if (!saveDB({ ...DB, entries: [...DB.entries, entry] })) return;
  S.timer = null;
  saveTimer();
  S.month = entry.date.slice(0, 7);
  render();
  const c = get.client(clientId);
  toast(`${fmtMinutes(billed)} lançados${billed > worked ? ' (mínimo de ' + fmtMinutes(billed) + ')' : ''}${c ? ' para ' + c.name : ''} · ${money(entryValue(entry))}.`);
}

/* ---------------------- cofre ---------------------- */
let unlockToken = 0;
async function tryUnlock(pin) {
  if (S.pinBusy) return;
  const wait = lockWaitMs();
  if (wait > 0) {
    S.pin = '';
    render();
    toast(`Aguarde ${Math.ceil(wait / 1000)} s antes de tentar de novo.`);
    return;
  }
  const token = ++unlockToken;
  S.pinBusy = true;
  render();
  let ok = false;
  try {
    ok = await unlockVault(pin);
  } catch (e) {
    ok = false;
  }
  if (token !== unlockToken) return;
  S.pinBusy = false;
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
      data: DB,
      timer: S.timer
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
  if (parsed.app && parsed.app !== 'TechGestor') throw new Error('não é um backup do TechGestor');
  const raw = parsed.data ? parsed.data : parsed;
  if (!looksLikeDB(raw)) throw new Error('estrutura incompleta');
  if (raw.version != null && (!isFinite(Number(raw.version)) || Number(raw.version) > DB_VERSION)) {
    throw new Error('backup de uma versão mais nova do app');
  }
  ['items', 'moves', 'creds', 'invoices'].forEach(k => {
    if (raw[k] != null && !Array.isArray(raw[k])) throw new Error('lista ' + k + ' inválida');
  });
  const clientIds = new Set();
  raw.clients.forEach(c => {
    if (!c || !str(c.id) || !str(c.name)) throw new Error('cliente sem nome ou identificador');
    if (clientIds.has(str(c.id))) throw new Error('cliente repetido');
    clientIds.add(str(c.id));
  });
  const entryIds = new Set();
  raw.entries.forEach(e => {
    if (!e || !str(e.id)) throw new Error('atendimento sem identificador');
    if (!clientIds.has(str(e.clientId))) throw new Error('atendimento ligado a um cliente que não existe');
    if (entryIds.has(str(e.id))) throw new Error('atendimento repetido');
    entryIds.add(str(e.id));
  });
  raw.invoices.forEach(i => {
    if (!i || !str(i.id)) throw new Error('comprovante sem identificador');
    if (!clientIds.has(str(i.clientId))) throw new Error('comprovante ligado a um cliente que não existe');
    if (i.payments != null && !Array.isArray(i.payments)) throw new Error('pagamentos inválidos');
    (i.payments || []).forEach(p => {
      if (!p || !isFinite(Number(p.amount)) || Number(p.amount) < 0) throw new Error('valor de pagamento inválido');
    });
  });
  if (raw.calls != null && !Array.isArray(raw.calls)) throw new Error('lista de chamados inválida');
  (raw.calls || []).forEach(call => {
    if (!call || !str(call.id)) throw new Error('chamado sem identificador');
    if (!clientIds.has(str(call.clientId))) throw new Error('chamado ligado a um cliente que não existe');
  });
  return raw;
}

function applyBackup(raw, timer) {
  const next = normalize(raw);
  let previousUndo;
  try {
    previousUndo = localStorage.getItem(PREIMPORT_KEY);
    localStorage.setItem(PREIMPORT_KEY, JSON.stringify(DB));
  } catch (e) {
    toast('Não foi possível guardar os dados atuais para desfazer a importação. Libere espaço e tente novamente.');
    return;
  }
  const hadLoadError = LOAD_ERROR;
  LOAD_ERROR = null;
  if (!saveDB(next)) {
    LOAD_ERROR = hadLoadError;
    try {
      if (previousUndo == null) localStorage.removeItem(PREIMPORT_KEY);
      else localStorage.setItem(PREIMPORT_KEY, previousUndo);
    } catch (e) {}
    return;
  }
  resetBackupSession();
  const restored = timer && get.client(timer.clientId) ? sanitizeTimer(timer) : null;
  S.timer = restored;
  saveTimer();
  backTo('inicio');
  toast('Backup restaurado.' + (restored ? ' O cronômetro que estava em andamento também voltou.' : ''));
}

function resetBackupSession() {
  S.pendingBackup = null;
  S.budgetDraft = null;
  lockVault();
  S.timer = null;
  saveTimer();
  S.backups = null;
  S.q = {};
  S.month = curMonth();
}

async function importData(file) {
  if (!file) return;
  let text;
  try {
    text = await file.text();
  } catch (e) {
    toast('Não foi possível ler o arquivo.');
    return;
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    toast('Backup inválido: arquivo ilegível.');
    return;
  }
  if (isEncryptedBackup(parsed)) {
    S.pendingBackup = { env: parsed, fileName: file.name || 'backup cifrado' };
    push({ name: 'backupSenha' });
    return;
  }
  let raw;
  try {
    raw = readBackupObject(parsed);
  } catch (e) {
    toast('Backup inválido: ' + (e && e.message ? e.message : 'arquivo ilegível') + '.');
    return;
  }
  if (!confirm('Substituir os dados deste aparelho pelo backup? O que está aqui será apagado (dá para desfazer em Ajustes → Backup).')) return;
  applyBackup(raw, parsed.timer);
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
      if (!c) break;
      const hasHistory = DB.entries.some(x => x.clientId === id) || DB.calls.some(x => x.clientId === id) || DB.invoices.some(x => x.clientId === id)
        || DB.creds.some(x => x.clientId === id) || DB.moves.some(x => x.clientId === id);
      if (hasHistory) {
        toast('Este cliente tem histórico. Use Arquivar para preservar atendimentos, comprovantes e pagamentos.');
        break;
      }
      if (!confirm(`Excluir "${c.name}"? O cliente não tem histórico registrado.`)) break;
      if (!saveDB({ ...DB, clients: DB.clients.filter(x => x.id !== id) })) break;
      if (S.timer && S.timer.clientId === id) { S.timer = null; saveTimer(); }
      backTo('clientes');
      toast('Cliente excluído.');
      break;
    }
    case 'archive-client': {
      const c = get.client(id);
      if (!c) break;
      if (!confirm(`Arquivar "${c.name}"? O histórico continua guardado, mas ele sai das listas de novos atendimentos e de cobrança.`)) break;
      if (!saveDB({ ...DB, clients: DB.clients.map(x => x.id === id ? { ...x, archived: true } : x) })) break;
      backTo('clientes');
      toast('Cliente arquivado. O histórico foi preservado.');
      break;
    }
    case 'unarchive-client': {
      const c = get.client(id);
      if (!c) break;
      if (!saveDB({ ...DB, clients: DB.clients.map(x => x.id === id ? { ...x, archived: false } : x) })) break;
      render();
      toast('Cliente reativado.');
      break;
    }
    case 'toggle-archived':
      S.q.showArchived = !S.q.showArchived;
      render();
      break;
    case 'new-hours': {
      const c = get.client(id);
      if (c && c.archived) { toast('Cliente arquivado. Reative-o para lançar novos atendimentos.'); break; }
      push({ name: 'horasForm', clientId: id });
      break;
    }
    case 'return-entry': {
      const original = DB.entries.find(x => x.id === id);
      const c = original ? get.client(original.clientId) : null;
      if (c && c.archived) { toast('Cliente arquivado. Reative-o para registrar retornos.'); break; }
      if (original) push({ name: 'horasForm', clientId: original.clientId, copyId: original.id });
      break;
    }
    case 'edit-entry': {
      const e = DB.entries.find(x => x.id === id);
      if (!e) break;
      if (entryLocked(e)) {
        toast('Atendimento já incluído em comprovante com pagamento. Estorne o pagamento antes de alterar.');
        break;
      }
      push({ name: 'horasForm', clientId: e.clientId, entryId: e.id });
      break;
    }
    case 'del-entry': {
      const e = DB.entries.find(x => x.id === id);
      if (!e) break;
      if (entryLocked(e)) {
        toast('Atendimento já incluído em comprovante com pagamento. Estorne o pagamento antes de excluir.');
        break;
      }
      if (!confirm('Excluir este lançamento de horas?')) break;
      if (!saveDB({ ...DB, entries: DB.entries.filter(x => x.id !== id) })) break;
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
    case 'timer-cancel':
      cancelTimer();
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
      if (!it) break;
      if (DB.moves.some(m => m.itemId === id)) {
        toast('Este item tem movimentações. Arquive para preservar o histórico.');
        break;
      }
      if (!confirm(`Excluir "${it.name}" do estoque?`)) break;
      if (!saveDB({ ...DB, items: DB.items.filter(x => x.id !== id) })) break;
      backTo('estoque');
      toast('Item excluído.');
      break;
    }
    case 'archive-item': {
      const it = get.item(id);
      if (!it) break;
      if (!confirm(`Arquivar "${it.name}"? O histórico de movimentações continua acessível.`)) break;
      if (!saveDB({ ...DB, items: DB.items.map(x => x.id === id ? { ...x, archived: true } : x) })) break;
      render();
      toast('Item arquivado.');
      break;
    }
    case 'unarchive-item': {
      const it = get.item(id);
      if (!it) break;
      if (!saveDB({ ...DB, items: DB.items.map(x => x.id === id ? { ...x, archived: false } : x) })) break;
      render();
      toast('Item reativado.');
      break;
    }
    case 'archive-items-view':
      S.q.archivedItems = !S.q.archivedItems;
      render();
      break;
    case 'reverse-move': {
      const m = DB.moves.find(x => x.id === id);
      if (!m) break;
      if (DB.moves.some(x => x.reverses === m.id)) {
        toast('Esta movimentação já foi estornada.');
        break;
      }
      const inv = invoiceOfMove(m);
      if (inv) {
        toast('Esta peça está no comprovante ' + (inv.number || '') + '. Cancele ou estorne o comprovante antes de estornar a peça.');
        break;
      }
      const it = get.item(m.itemId);
      if (!it) {
        toast('Item não encontrado para estornar.');
        break;
      }
      if (m.type === 'in' && it.qty < m.qty) {
        toast('O estoque atual não permite estornar esta entrada.');
        break;
      }
      if (!confirm(`Estornar ${m.type === 'out' ? 'a saída' : 'a entrada'} de ${m.qty} un de ${moveName(m)}?`)) break;
      const reversal = {
        id: uid('mv'),
        itemId: m.itemId,
        type: m.type === 'out' ? 'in' : 'out',
        qty: m.qty,
        clientId: m.clientId || null,
        date: todayISO(),
        note: 'Estorno de ' + fmtDate(m.date) + (m.note ? ' · ' + m.note : ''),
        itemName: moveName(m),
        salePrice: m.salePrice,
        costPrice: m.costPrice,
        invoiceId: null,
        reverses: m.id
      };
      const nextQty = it.qty + (reversal.type === 'in' ? m.qty : -m.qty);
      if (!saveDB({
        ...DB,
        items: DB.items.map(x => x.id === it.id ? { ...x, qty: nextQty } : x),
        moves: [...DB.moves, reversal]
      })) break;
      render();
      toast('Movimentação estornada. O registro original foi mantido.');
      break;
    }
    case 'move':
      push({ name: 'mov', id, type: btn.dataset.type });
      break;
    case 'pin-key': {
      if (S.pinBusy) break;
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
      if (p) copySecret(secretOf(p));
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
      push({ name: 'preview', clientId: id, month: btn.dataset.month || S.month });
      break;
    case 'client-invoices':
      S.q.invClient = id;
      go('faturas');
      break;
    case 'view-invoice':
      push({ name: 'fatura', id });
      break;
    case 'call-filter':
      S.q.callFilter = btn.dataset.v;
      render();
      break;
    case 'new-call':
      S.q.callClient = id || '';
      push({ name: 'chamadoForm', id: '' });
      break;
    case 'open-call':
      push({ name: 'chamado', id });
      break;
    case 'edit-call':
      push({ name: 'chamadoForm', id });
      break;
    case 'call-hours': {
      const call = get.call(id);
      if (call) push({ name: 'horasForm', clientId: call.clientId, callId: call.id });
      break;
    }
    case 'call-part':
      push({ name: 'chamadoPeca', callId: id });
      break;
    case 'open-reports':
      push({ name: 'relatorios' });
      break;
    case 'budget-edit':
      S.budgetDraft = null;
      push({ name: 'orcamento', callId: id });
      break;
    case 'budget-del': {
      const d = S.budgetDraft;
      if (d) {
        d.lines = d.lines.filter(l => l.id !== id);
        render();
      }
      break;
    }
    case 'budget-decide': {
      const call = get.call(id);
      const v = btn.dataset.v;
      if (!call || !call.budget || ['aprovado', 'recusado'].indexOf(v) < 0) break;
      const now = new Date().toISOString();
      const next = {
        ...call,
        budget: { ...call.budget, status: v, decidedAt: now },
        status: v === 'aprovado' && ['aberto', 'orcamento'].indexOf(call.status) >= 0 ? 'aprovado' : call.status,
        updatedAt: now
      };
      if (!saveDB({ ...DB, calls: DB.calls.map(c => c.id === id ? next : c) })) break;
      render();
      toast(v === 'aprovado' ? 'Orçamento aprovado. O chamado está liberado para execução.' : 'Orçamento marcado como recusado.');
      break;
    }
    case 'budget-pdf': {
      const call = get.call(id);
      if (call && call.budget) shareBudgetPdf(call);
      else toast('Crie o orçamento antes de gerar o PDF.');
      break;
    }
    case 'copy-budget': {
      const call = get.call(id);
      if (call && call.budget) copyText(budgetText(call), 'Orçamento');
      break;
    }
    case 'call-status': {
      const call = get.call(id);
      const status = btn.dataset.status;
      if (!call || !CALL_STATUS[status]) break;
      if (status === 'cancelado' && !confirm('Cancelar este chamado? O histórico de horas e peças continua guardado.')) break;
      if (status === 'entregue' && !confirm('Registrar a entrega do equipamento ao cliente?')) break;
      const now = new Date().toISOString();
      const next = { ...call, status, updatedAt: now };
      if (status === 'entregue') { next.deliveredAt = now; next.closedAt = now; }
      if (status === 'pronto' || status === 'cancelado') next.closedAt = now;
      if (status === 'aprovado' && call.budget && call.budget.status === 'pendente') {
        next.budget = { ...call.budget, status: 'aprovado', decidedAt: now };
      }
      if (!saveDB({ ...DB, calls: DB.calls.map(c => c.id === id ? next : c) })) break;
      render();
      toast('Chamado atualizado: ' + (CALL_STATUS[status] || status) + '.');
      break;
    }
    case 'return-part': {
      const m = DB.moves.find(x => x.id === id);
      if (!m || m.type !== 'out') break;
      if (DB.moves.some(x => x.reverses === m.id)) {
        toast('Esta peça já foi devolvida ao estoque.');
        break;
      }
      const inv = invoiceOfMove(m);
      if (inv) {
        toast('Esta peça está no comprovante ' + (inv.number || '') + '. Cancele ou estorne o comprovante antes de devolver.');
        break;
      }
      const it = get.item(m.itemId);
      if (!it) {
        toast('Item não encontrado para devolver.');
        break;
      }
      if (!confirm(`Devolver ${m.qty} un de ${moveName(m)} ao estoque?`)) break;
      const back = {
        id: uid('mv'),
        itemId: m.itemId,
        type: 'in',
        qty: m.qty,
        clientId: m.clientId || null,
        date: todayISO(),
        note: 'Devolução de peça' + (m.note ? ' · ' + m.note : ''),
        itemName: moveName(m),
        salePrice: m.salePrice,
        costPrice: m.costPrice,
        invoiceId: null,
        callId: m.callId || null,
        reverses: m.id
      };
      if (!saveDB({
        ...DB,
        items: DB.items.map(x => x.id === it.id ? { ...x, qty: it.qty + m.qty } : x),
        moves: [...DB.moves, back]
      })) break;
      render();
      toast(`${m.qty} un devolvida(s) ao estoque. A saída original ficou no histórico.`);
      break;
    }
    case 'del-call': {
      const call = get.call(id);
      if (!call) break;
      if (DB.entries.some(e => e.callId === id) || DB.moves.some(m => m.callId === id)) {
        toast('Este chamado tem serviços ou peças. Cancele-o em vez de excluir.');
        break;
      }
      if (!confirm('Excluir este chamado sem serviços, peças ou orçamento?')) break;
      if (!saveDB({ ...DB, calls: DB.calls.filter(c => c.id !== id) })) break;
      backTo('chamados');
      toast('Chamado excluído.');
      break;
    }
    case 'export-csv': {
      try {
        shareCsv('techgestor-relatorio-' + S.month + '.csv', reportCsv(S.month), 'Relatório ' + monthLabel(S.month));
      } catch (e) {
        toast('Não foi possível gerar o CSV.');
      }
      break;
    }
    case 'copy-report': {
      const r = reportFor(S.month);
      copyText([
        'Relatório · ' + monthLabel(S.month),
        'Produzido: ' + money(r.produced),
        'Faturado: ' + money(r.billed),
        'Recebido: ' + money(r.received),
        'Sem comprovante: ' + money(r.unbilled),
        'Peças vendidas: ' + money(r.partsRevenue),
        'Custo das peças: ' + money(r.partsCost),
        'Margem: ' + money(r.margin),
        'Horas cobradas: ' + fmtMinutes(r.minutes),
        'Chamados em andamento: ' + r.callsOpen
      ].join('\n'), 'Relatório');
      break;
    }
    case 'bio-enable':
      enableVaultBio();
      break;
    case 'bio-disable':
      disableVaultBio();
      break;
    case 'bio-unlock':
      unlockWithBio();
      break;
    case 'save-invoice': {
      const numberEl = document.getElementById('invoiceNumber');
      const number = numberEl && numberEl.value.trim();
      const inv = saveInvoiceChanges(draft => buildInvoice(draft, id, btn.dataset.month, { number }));
      if (!inv) {
        toast('Não há atendimentos ou peças novas neste mês para gerar.');
        break;
      }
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
      const hasOpen = DB.invoices.some(i => i.clientId === id && i.month === mk
        && ['pendente', 'enviado'].indexOf(invoicePayStatus(i)) >= 0);
      const unbilled = unbilledTotal(id, mk);
      let inv = null;
      if (hasOpen || unbilled > 0) {
        inv = saveInvoiceChanges(draft => buildInvoice(draft, id, mk, { number }));
      }
      if (!inv) {
        inv = DB.invoices
          .filter(i => i.clientId === id && i.month === mk && invoicePayStatus(i) !== 'cancelado')
          .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')))
          .pop() || null;
      }
      if (!inv) {
        toast('Não há horas ou peças neste mês para enviar.');
        break;
      }
      if (!(inv.items || []).length && !(inv.partItems || []).length) {
        toast('Este comprovante não tem serviços ou peças; não é possível enviar vazio.');
        break;
      }
      openMail(inv, false);
      push({ name: 'enviada', invoiceId: inv.id });
      break;
    }
    case 'mark-sent': {
      const inv = get.invoice(id);
      if (!inv || inv.sentAt) break;
      const ps = invoicePayStatus(inv);
      const sent = {
        ...inv,
        sentAt: new Date().toISOString(),
        status: ps === 'pago' ? 'pago' : ps === 'parcial' ? 'parcial' : 'enviado'
      };
      if (!saveDB({ ...DB, invoices: DB.invoices.map(i => i.id === inv.id ? sent : i) })) break;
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
      if (!inv) break;
      if (invoicePayStatus(inv) === 'cancelado') {
        toast('Comprovante cancelado não pode receber pagamento.');
        break;
      }
      if (invoiceBalance(inv) <= 0) {
        toast('Este comprovante já está totalmente pago.');
        break;
      }
      push({ name: 'pagamento', invoiceId: inv.id });
      break;
    }
    case 'refund-invoice': {
      const inv = get.invoice(id);
      if (!inv || invoiceReceived(inv) <= 0.005) break;
      push({ name: 'estorno', invoiceId: inv.id });
      break;
    }
    case 'cancel-invoice': {
      const inv = get.invoice(id);
      if (!inv) break;
      if (invoiceReceived(inv) > 0.005) {
        toast('Estorne os pagamentos antes de cancelar este comprovante.');
        break;
      }
      if (!confirm(`Cancelar o comprovante ${inv.number}? Ele permanece no histórico e os atendimentos voltam a ficar sem comprovante.`)) break;
      const cancelled = saveInvoiceChanges(draft => {
        const doc = draft.invoices.find(i => i.id === id);
        if (!doc) return null;
        (doc.entryIds || []).forEach(eid => {
          const e = draft.entries.find(x => x.id === eid);
          if (e && e.invoiceId === doc.id) e.invoiceId = null;
        });
        (doc.moveIds || []).forEach(mid => {
          const m = draft.moves.find(x => x.id === mid);
          if (m && m.invoiceId === doc.id) m.invoiceId = null;
        });
        doc.entryIds = [];
        doc.moveIds = [];
        doc.status = 'cancelado';
        doc.cancelledAt = new Date().toISOString();
        doc.cancelReason = 'Cancelado pelo usuário';
        return doc;
      });
      if (!cancelled) break;
      backTo('faturas');
      toast('Comprovante cancelado. O histórico foi preservado.');
      break;
    }
    case 'del-invoice': {
      const inv = get.invoice(id);
      if (!inv) break;
      if (inv.payments && inv.payments.length) {
        toast('Comprovante com pagamento não pode ser excluído. Use Cancelar ou Estornar.');
        break;
      }
      if (inv.cancelledAt) {
        toast('Comprovante cancelado fica no histórico; não pode ser excluído.');
        break;
      }
      if (!confirm('Excluir este comprovante sem pagamento? Os atendimentos voltam a ficar sem comprovante.')) break;
      const saved = saveDB({
        ...DB,
        invoices: DB.invoices.filter(x => x.id !== id),
        entries: DB.entries.map(e => e.invoiceId === id ? { ...e, invoiceId: null } : e),
        moves: DB.moves.map(m => m.invoiceId === id ? { ...m, invoiceId: null } : m)
      });
      if (!saved) break;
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
      const made = saveInvoiceChanges(draft => pend.map(c => buildInvoice(draft, c.id, target)).filter(Boolean));
      if (!made || !made.length) {
        toast('Nada novo para gerar em ' + monthLabel(target) + '.');
        break;
      }
      S.month = target;
      go('faturas');
      toast(`${made.length} comprovante(s) de ${monthLabel(target)} gerado(s). Abra cada um para enviar.`);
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
    case 'recovery-export': {
      const name = 'techgestor-dados-originais-' + todayISO() + '.json';
      try {
        const blob = new Blob([LOAD_RAW || ''], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 6000);
        toast('Arquivo original exportado. Guarde-o antes de continuar.');
      } catch (e) {
        toast('Não foi possível exportar o arquivo original.');
      }
      break;
    }
    case 'recovery-reset':
      if (!confirm('Descartar os dados ilegíveis e começar vazio? Exporte o arquivo original antes.')) break;
      if (!confirm('Tem certeza? Sem o arquivo exportado não há como recuperar.')) break;
      try {
        localStorage.removeItem(DB_KEY);
        localStorage.removeItem(PREIMPORT_KEY);
        localStorage.removeItem(TIMER_KEY);
      } catch (e) {}
      LOAD_ERROR = null;
      LOAD_RAW = '';
      DB = emptyDB();
      S.timer = null;
      S.stack = [{ name: 'inicio' }];
      S.tab = 'inicio';
      render();
      toast('App reiniciado. As configurações iniciais foram abertas.');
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
    const min = Number(el.form.dataset.min) || 0;
    if ((el === fields.arrival || el === fields.departure) && fields.arrival.value && fields.departure.value) {
      const minuteOfDay = value => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
      const difference = minuteOfDay(fields.departure.value) - minuteOfDay(fields.arrival.value);
      worked.value = difference < 0 ? difference + 1440 : difference;
    }
    if (el !== billed && [fields.arrival, fields.departure, worked].includes(el) && !el.form.dataset.manualBill) {
      /* O mínimo de cobrança entra automaticamente; o tempo trabalhado fica intacto. */
      billed.value = String(Math.max(num(worked.value), min));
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
    if (!cryptoAvailable()) {
      return toast('Este aparelho não oferece a criptografia necessária para o cofre. Atualize o Android System WebView.');
    }
    DB.onboarded = true;
    try {
      const made = await createVault(pin);
      DB.settings.vault = made.meta;
      DB.settings.pin = '';
      S.key = made.key;
      S.secrets = {};
    } catch (e) {
      DB.onboarded = false;
      return toast('Não foi possível criar o cofre cifrado. Nada foi salvo.');
    }
    if (!persist()) return;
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
      notes: text(data.notes),
      minMinutes: Math.max(0, Math.round(num(data.minMinutes)))
    };
    const saved = id
      ? saveDB({ ...DB, clients: DB.clients.map(x => x.id === id ? { ...x, ...payload } : x) })
      : saveDB({ ...DB, clients: [...DB.clients, Object.assign({ id: uid('cl'), archived: false }, payload)] });
    if (!saved) return;
    S.stack.pop();
    render();
    toast('Cliente salvo.');
    return;
  }

  if (kind === 'horas') {
    const worked = num(data.workedMinutes);
    const billedRaw = num(data.billedMinutes);
    const freeReason = text(data.freeReason);
    const billNote = text(data.billNote);
    const entryId = form.dataset.entry;
    const clientEntry = key => DB.entries.find(e => e.id === key && e.clientId === id);
    const current = entryId ? clientEntry(entryId) : null;
    const copyId = currentScreen().copyId;
    const original = copyId ? clientEntry(copyId) : null;
    if ((entryId && !current) || (copyId && !original)) return toast('Atendimento não encontrado.');
    if (current && entryLocked(current)) {
      return toast('Atendimento já incluído em comprovante com pagamento. Estorne o pagamento antes de alterar.');
    }
    if (!get.client(id) || worked <= 0) return toast('Informe o tempo trabalhado.');
    if (billedRaw < 0) return toast('O tempo cobrado não pode ser negativo.');
    if (billedRaw === 0 && !FREE_REASONS[freeReason]) return toast('Escolha o motivo para não cobrar este atendimento.');
    if (!!data.arrival !== !!data.departure) return toast('Preencha os dois horários ou deixe ambos em branco.');
    let nextDay = false;
    if (data.arrival && data.departure) {
      const toMin = v => Number(v.slice(0, 2)) * 60 + Number(v.slice(3));
      let diff = toMin(data.departure) - toMin(data.arrival);
      if (diff < 0) {
        nextDay = true;
        diff += 1440;
        if (!confirm('A saída é anterior à chegada. O atendimento terminou no dia seguinte?')) return;
      }
      if (Math.abs(diff - worked) > 1 && !billNote) {
        if (!confirm('O tempo trabalhado não confere com os horários (diferença de ' + fmtMinutes(Math.abs(diff - worked)) + '). Salvar mesmo assim?')) return;
      }
    }
    if (worked > 960 && !billNote) {
      if (!confirm('Foram mais de 16 horas neste atendimento. Confirma o lançamento?')) return;
    }
    const billed = billedRaw === 0 ? 0 : Math.max(1, Math.round(billedRaw));
    const entry = {
      ...(current || { id: uid('entry'), clientId: id, rate: rateOf(id), source: 'manual', invoiceId: null }),
      callId: text(form.dataset.call) || (current ? current.callId : null),
      returnOf: original ? original.returnOf || original.id : (current && current.returnOf) || '',
      returnDate: original ? original.returnDate || original.date : (current && current.returnDate) || '',
      date: text(data.date) || todayISO(),
      arrival: text(data.arrival),
      departure: text(data.departure),
      workedMinutes: worked,
      billedMinutes: billed,
      hours: billed / 60,
      description: text(data.description) || 'Serviço técnico',
      chamado: text(data.chamado),
      freeReason: billed === 0 ? freeReason : '',
      billNote,
      nextDay
    };
    const entries = current ? DB.entries.map(e => e.id === current.id ? entry : e) : [...DB.entries, entry];
    if (!saveDB({ ...DB, entries })) return;
    S.month = entry.date.slice(0, 7);
    S.stack.pop();
    render();
    toast(current ? 'Alterações salvas.' : (billed === 0 ? 'Atendimento sem cobrança registrado.' : 'Atendimento registrado.'));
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
      const saved = saveDB({ ...DB, items: DB.items.map(x => x.id === id ? { ...x, ...payload } : x) });
      if (!saved) return;
    } else {
      const qty = Math.max(0, Math.round(num(data.qty)));
      const item = Object.assign({ id: uid('it'), qty, archived: false }, payload);
      /* Quantidade inicial vira movimentação de abertura no histórico. */
      const opening = qty > 0 ? [{
        id: uid('mv'), itemId: item.id, type: 'in', qty, clientId: null, date: todayISO(),
        note: 'Saldo inicial', itemName: item.name, salePrice: num(item.salePrice),
        costPrice: num(item.costPrice), invoiceId: null, reverses: null
      }] : [];
      if (!saveDB({ ...DB, items: [...DB.items, item], moves: [...DB.moves, ...opening] })) return;
    }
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
    const move = {
      id: uid('mv'),
      itemId: it.id,
      type,
      qty,
      clientId: type === 'out' ? (text(data.clientId) || null) : null,
      date: text(data.date) || todayISO(),
      note: text(data.note),
      itemName: it.name,
      salePrice: num(it.salePrice),
      costPrice: num(it.costPrice),
      invoiceId: null,
      reverses: null
    };
    const saved = saveDB({
      ...DB,
      items: DB.items.map(x => x.id === it.id ? { ...x, qty: it.qty + (type === 'in' ? qty : -qty) } : x),
      moves: [...DB.moves, move]
    });
    if (!saved) return;
    S.stack.pop();
    render();
    toast(`${type === 'out' ? 'Saída' : 'Entrada'} de ${qty} un registrada.`);
    return;
  }

  if (kind === 'cred') {
    const service = text(data.service);
    if (!service) return toast('Informe o serviço.');
    if (!DB.clients.length) return toast('Cadastre um cliente antes de guardar senhas.');
    /* Senha preserva espaços digitados; só os demais campos são aparados. */
    const plain = String(data.password == null ? '' : data.password);
    if (!cryptoAvailable() || !S.key) {
      return toast('O cofre precisa de criptografia para guardar senhas. Desbloqueie o cofre em um aparelho compatível.');
    }
    const payload = {
      clientId: text(data.clientId) || (DB.clients[0] ? DB.clients[0].id : ''),
      service,
      username: text(data.username),
      url: text(data.url),
      notes: text(data.notes)
    };
    if (id) {
      const p = get.cred(id);
      if (!p) return toast('Credencial não encontrada.');
      const updated = { ...p, ...payload };
      try {
        await storePassword(updated, plain);
      } catch (e) {
        return toast('Não foi possível cifrar a senha. A credencial original foi mantida.');
      }
      if (!saveDB({ ...DB, creds: DB.creds.map(x => x.id === id ? updated : x) })) {
        delete S.secrets[updated.id];
        return;
      }
    } else {
      const cred = Object.assign({ id: uid('cr'), password: '', enc: null }, payload);
      try {
        await storePassword(cred, plain);
      } catch (e) {
        return toast('Não foi possível cifrar a senha. Nada foi salvo.');
      }
      if (!saveDB({ ...DB, creds: [...DB.creds, cred] })) {
        delete S.secrets[cred.id];
        return;
      }
    }
    S.stack.pop();
    render();
    toast('Credencial salva no cofre.');
    return;
  }

  if (kind === 'tech') {
    const name = text(data.name);
    if (!name) return toast('Informe seu nome ou empresa.');
    const tech = {
      name,
      doc: text(data.doc),
      email: text(data.email),
      phone: text(data.phone),
      rate: num(data.rate)
    };
    if (!saveDB({ ...DB, settings: { ...DB.settings, tech } })) return;
    render();
    toast('Seus dados foram atualizados.');
    return;
  }

  if (kind === 'pay') {
    const pay = { pix: text(data.pix), bank: text(data.bank) };
    if (!saveDB({ ...DB, settings: { ...DB.settings, pay } })) return;
    render();
    toast('Dados de pagamento salvos.');
    return;
  }

  if (kind === 'faturamento') {
    const minMinutes = Math.max(0, Math.round(num(data.minMinutes)));
    const dueDays = Math.min(180, Math.max(0, Math.round(num(data.dueDays))));
    if (!saveDB({ ...DB, settings: { ...DB.settings, minMinutes, dueDays } })) return;
    render();
    toast(minMinutes > 0
      ? 'Faturamento salvo: mínimo de ' + (minMinutes ? fmtMinutes(minMinutes) : 'nenhum') + ' · vencimento em ' + dueDays + ' dia(s).'
      : 'Tempo mínimo de cobrança desligado.');
    return;
  }

  if (kind === 'pagamento') {
    const inv = get.invoice(id);
    if (!inv) return toast('Comprovante não encontrado.');
    if (invoicePayStatus(inv) === 'cancelado') return toast('Comprovante cancelado não recebe pagamento.');
    const amount = round2(num(data.amount));
    const balance = invoiceBalance(inv);
    if (amount <= 0) return toast('Informe um valor maior que zero.');
    if (amount > balance + 0.005) return toast(`O saldo deste comprovante é ${money(balance)}.`);
    const at = data.at ? new Date(data.at) : new Date();
    if (isNaN(at.getTime())) return toast('Data do recebimento inválida.');
    const payment = {
      id: uid('pay'),
      at: at.toISOString(),
      amount,
      method: text(data.method),
      note: text(data.note),
      type: 'payment'
    };
    const saved = saveInvoiceChanges(draft => {
      const doc = draft.invoices.find(i => i.id === inv.id);
      if (!doc) return null;
      doc.payments = [...(doc.payments || []), payment];
      doc.status = invoiceReceived(doc) >= num(doc.total) - 0.005 ? 'pago' : 'parcial';
      const c = draft.clients.find(x => x.id === doc.clientId);
      if (c && !doc.client) doc.client = invoiceClientDetails(c);
      if (!doc.tech) doc.tech = { ...draft.settings.tech };
      if (!doc.pay) doc.pay = { ...draft.settings.pay };
      return doc;
    });
    if (!saved) return;
    backTo('faturas');
    toast(invoiceBalance(saved) > 0.005
      ? `Recebimento de ${money(amount)} registrado. Saldo: ${money(invoiceBalance(saved))}.`
      : `Comprovante pago: ${money(invoiceReceived(saved))} recebidos.`);
    return;
  }

  if (kind === 'estorno') {
    const inv = get.invoice(id);
    if (!inv) return toast('Comprovante não encontrado.');
    const received = invoiceReceived(inv);
    if (received <= 0.005) return toast('Este comprovante não tem pagamento para estornar.');
    const reason = text(data.reason);
    if (!reason) return toast('Informe o motivo do estorno.');
    const saved = saveInvoiceChanges(draft => {
      const doc = draft.invoices.find(i => i.id === inv.id);
      if (!doc) return null;
      doc.payments = [...(doc.payments || []), {
        id: uid('pay'),
        at: new Date().toISOString(),
        amount: received,
        method: '',
        note: reason,
        type: 'refund'
      }];
      const left = invoiceReceived(doc);
      doc.status = left >= num(doc.total) - 0.005 ? 'pago' : (left > 0.005 ? 'parcial' : (doc.sentAt ? 'enviado' : 'pendente'));
      return doc;
    });
    if (!saved) return;
    backTo('faturas');
    toast(`Estorno de ${money(received)} registrado. O comprovante voltou a ficar em aberto.`);
    return;
  }

  if (kind === 'chamado') {
    const clientId = text(data.clientId);
    const c = get.client(clientId);
    if (!c) return toast('Escolha o cliente do chamado.');
    const current = id ? get.call(id) : null;
    if (!current && c.archived) return toast('Cliente arquivado. Reative-o para abrir um chamado.');
    const status = CALL_STATUS[text(data.status)] ? text(data.status) : 'aberto';
    const openedAt = /^\d{4}-\d{2}-\d{2}$/.test(text(data.openedAt)) ? text(data.openedAt) : todayISO();
    const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(text(data.dueDate)) ? text(data.dueDate) : '';
    const payload = {
      clientId,
      equipment: text(data.equipment),
      brand: text(data.brand),
      model: text(data.model),
      serial: text(data.serial),
      defect: text(data.defect),
      diagnosis: text(data.diagnosis),
      status,
      openedAt,
      dueDate
    };
    const now = new Date().toISOString();
    const draft = {
      ...DB,
      calls: DB.calls.map(x => ({ ...x })),
      settings: { ...DB.settings }
    };
    let call;
    if (current) {
      call = { ...current, ...payload, updatedAt: now };
      if (status === 'entregue' && !current.deliveredAt) { call.deliveredAt = now; call.closedAt = now; }
      if (CALL_OPEN.indexOf(status) >= 0) { call.deliveredAt = ''; call.closedAt = ''; }
      draft.calls = draft.calls.map(x => x.id === current.id ? call : x);
    } else {
      call = {
        id: uid('call'),
        number: nextCallNumber(draft),
        ...payload,
        closedAt: '',
        deliveredAt: '',
        notes: [],
        budget: null,
        createdAt: now,
        updatedAt: now
      };
      draft.calls.push(call);
    }
    if (!saveDB(draft)) return;
    S.stack.pop();
    render();
    toast(current ? 'Chamado atualizado.' : `Chamado ${call.number} aberto.`);
    return;
  }

  if (kind === 'budget-line') {
    const call = get.call(id);
    if (!call) return toast('Chamado não encontrado.');
    const d = budgetDraft(call);
    const item = data.itemId ? get.item(text(data.itemId)) : null;
    const desc = text(data.desc) || (item ? item.name : '');
    if (!desc) return toast('Descreva o item do orçamento.');
    const qty = Math.max(1, Math.round(num(data.qty)));
    const price = text(data.price) === '' ? (item ? num(item.salePrice) : 0) : num(data.price);
    d.lines.push({
      id: uid('bl'),
      kind: item ? 'part' : (data.kind === 'part' ? 'part' : 'service'),
      itemId: item ? item.id : null,
      desc,
      qty,
      price
    });
    render();
    toast('Item adicionado ao orçamento.');
    return;
  }

  if (kind === 'budget-save') {
    const call = get.call(id);
    if (!call) return toast('Chamado não encontrado.');
    const d = budgetDraft(call);
    if (!d.lines.length) return toast('Adicione pelo menos um item ao orçamento.');
    const now = new Date().toISOString();
    const budget = {
      lines: d.lines.map(l => ({ ...l })),
      status: 'pendente',
      validUntil: text(data.validUntil),
      note: text(data.note),
      createdAt: (call.budget && call.budget.createdAt) || now,
      decidedAt: ''
    };
    const next = {
      ...call,
      budget,
      status: call.status === 'aberto' ? 'orcamento' : call.status,
      updatedAt: now
    };
    if (!saveDB({ ...DB, calls: DB.calls.map(x => x.id === call.id ? next : x) })) return;
    S.budgetDraft = null;
    S.stack.pop();
    render();
    toast('Orçamento salvo. Gere o PDF para enviar ao cliente.');
    return;
  }

  if (kind === 'call-part') {
    const call = get.call(id);
    const it = get.item(text(data.itemId));
    const qty = Math.round(num(data.qty));
    if (!call || !it || qty <= 0) return toast('Escolha a peça e a quantidade.');
    if (call.status === 'cancelado') return toast('Chamado cancelado não recebe peças.');
    if (qty > it.qty) return toast(`Só há ${it.qty} un em estoque.`);
    const move = {
      id: uid('mv'),
      itemId: it.id,
      type: 'out',
      qty,
      clientId: call.clientId,
      callId: call.id,
      date: text(data.date) || todayISO(),
      note: text(data.note),
      itemName: it.name,
      salePrice: num(it.salePrice),
      costPrice: num(it.costPrice),
      invoiceId: null,
      reverses: null
    };
    if (!saveDB({
      ...DB,
      items: DB.items.map(x => x.id === it.id ? { ...x, qty: it.qty - qty } : x),
      moves: [...DB.moves, move]
    })) return;
    S.stack.pop();
    render();
    toast(`${qty} un de ${it.name} lançada(s) no chamado.`);
    return;
  }

  if (kind === 'call-note') {
    const call = get.call(id);
    const note = text(data.text);
    if (!call || !note) return toast('Escreva a anotação.');
    const next = {
      ...call,
      notes: [...call.notes, { at: new Date().toISOString(), text: note }],
      updatedAt: new Date().toISOString()
    };
    if (!saveDB({ ...DB, calls: DB.calls.map(c => c.id === id ? next : c) })) return;
    render();
    toast('Anotação adicionada ao chamado.');
    return;
  }

  if (kind === 'due') {
    const inv = get.invoice(id);
    if (!inv) return toast('Comprovante não encontrado.');
    const due = text(data.dueDate);
    if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due)) return toast('Data de vencimento inválida.');
    if (!saveDB({ ...DB, invoices: DB.invoices.map(i => i.id === id ? { ...i, dueDate: due } : i) })) return;
    render();
    toast(due ? 'Vencimento salvo para ' + fmtDate(due) + '.' : 'Vencimento removido.');
    return;
  }

  if (kind === 'export-enc') {
    const password = String(data.password == null ? '' : data.password);
    const repeat = String(data.password2 == null ? '' : data.password2);
    if (password !== repeat) return toast('As senhas não conferem.');
    if (password && password.length < 6) return toast('Use uma senha com pelo menos 6 caracteres.');
    if (!password && !confirm('Exportar sem senha? O arquivo poderá ser lido por qualquer pessoa que o tiver.')) return;
    try {
      await exportBackupWithPassword(password);
    } catch (e) {
      toast('Não foi possível gerar o backup ' + (password ? 'cifrado' : '') + '.');
    }
    return;
  }

  if (kind === 'backup-open') {
    const pending = S.pendingBackup;
    if (!pending) return toast('Escolha o arquivo de backup novamente.');
    const password = String(data.password == null ? '' : data.password);
    let text;
    try {
      text = await decryptBackup(pending.env, password);
    } catch (e) {
      return toast('Senha incorreta ou arquivo alterado. Tente novamente.');
    }
    let parsed;
    let raw;
    try {
      parsed = JSON.parse(text);
      raw = readBackupObject(parsed);
    } catch (e) {
      return toast('Backup inválido: ' + (e && e.message ? e.message : 'conteúdo ilegível') + '.');
    }
    if (!confirm('Substituir os dados deste aparelho pelo backup? O que está aqui será apagado (dá para desfazer em Ajustes → Backup).')) return;
    S.pendingBackup = null;
    applyBackup(raw, parsed.timer);
    return;
  }

  if (kind === 'pin') {
    const pin = text(data.pin);
    if (!/^\d{4}$/.test(pin)) return toast('O PIN precisa ter 4 dígitos.');
    if (pin !== text(data.pin2)) return toast('Os PINs não conferem.');
    if (!S.vault) return toast('Desbloqueie o cofre na aba Senhas antes de trocar o PIN.');
    if (!cryptoAvailable()) {
      return toast('Este aparelho não oferece criptografia; o PIN não pode ser alterado com segurança.');
    }
    try {
      await setVaultPin(pin);
    } catch (e) {
      toast('Não foi possível atualizar o PIN. Nenhuma credencial foi alterada.');
      return;
    }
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
  if (document.hidden) {
    unlockToken++;
    S.pinBusy = false;
    S.pin = '';
    autoLockVault('Cofre bloqueado ao sair do app.');
  } else S.lastActivity = Date.now();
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

if (window.matchMedia) {
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const cb = () => { if (DB.settings.theme === 'auto') render(); };
  if (typeof mq.addEventListener === 'function') mq.addEventListener('change', cb);
  else if (typeof mq.addListener === 'function') mq.addListener(cb);
}

render();
